// Strict Touchstone 1.x .s2p subset: explicit header, 50-ohm S data, one 9-number network row per frequency.
// Source: IBIS Touchstone 2.1 specification (2024), pp. 6, 14–15, https://ibis.org/touchstone_ver2.1/touchstone_ver2_1.pdf
// No version 2.x, noise data, other impedances, interpolation, or instrument acquisition.
import { validateDataset } from './rf-dataset.js';
function parseS2P(text){
 if(typeof text!=="string"||text.length>2e6)throw Error("Invalid or oversized Touchstone text");
 let unit,format,header=false;const rows=[];
 const factors={HZ:1,KHZ:1e3,MHZ:1e6,GHZ:1e9};
 for(const raw of text.split(/\r?\n/)){
  const line=raw.split("!")[0].trim();
  if(!line)continue;
  if(line.startsWith("#")){
   if(header||rows.length)throw Error("Multiple or misplaced option lines");
   const p=line.slice(1).trim().toUpperCase().split(/\s+/);
   if(p.length!==5||!Object.hasOwn(factors,p[0])||p[1]!=="S"||!["RI","MA","DB"].includes(p[2])||p[3]!=="R"||Number(p[4])!==50)throw Error("Requires explicit 50-ohm S parameter option line");
   unit=p[0];format=p[2];header=true;continue;
  }
  if(line.startsWith("[")||!header)throw Error("Unsupported Touchstone variant");
  const a=line.split(/\s+/);
  if(a.length!==9||a.some(v=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(v)))throw Error("Requires one full 2-port network row per frequency; no noise section");
  const vals=a.map(Number),f=vals[0]*factors[unit],hz=Math.round(f);
  if(!vals.every(Number.isFinite)||!Number.isSafeInteger(hz)||Math.abs(hz-f)>.0001||hz<1e6||hz>100e9||rows.length&&hz<=rows.at(-1).frequencyHz)throw Error("Invalid or unordered frequency");
  const pair=(a,b)=>{if(format==="RI")return[a,b];if(format==="MA"&&a<0)throw Error("Negative linear magnitude");const m=format==="DB"?10**(a/20):a,p=b*Math.PI/180;return [m*Math.cos(p),m*Math.sin(p)];};
  const values=[];for(let i=1;i<9;i+=2){const p=pair(vals[i],vals[i+1]);if(!p.every(Number.isFinite))throw Error("Invalid complex value");values.push(p);}
  rows.push({frequencyHz:hz,values});if(rows.length>4096)throw Error("Too many frequencies");
 }
 if(!header||!rows.length)throw Error("Empty Touchstone data");
 return rows;
}

function fromS2P(reference,scan,repeat,metadata){
 if(!metadata||!Array.isArray(metadata.geometry?.antennas)||metadata.geometry.antennas.length!==2)throw Error("Exactly two ordered port antennas required");
 const r=parseS2P(reference),s=parseS2P(scan),p=parseS2P(repeat),freq=r.map(v=>v.frequencyHz);
 for(const a of [s,p])if(a.length!==r.length||a.some((v,i)=>v.frequencyHz!==freq[i]))throw Error("Frequency grids differ; no implicit interpolation");
 const [A,B]=metadata.geometry.antennas.map(a=>a.id);
 const pairs=[{tx:A,rx:A},{tx:A,rx:B},{tx:B,rx:A},{tx:B,rx:B}];
 const pack=(a,key)=>({calibrationId:metadata.calibration?.id,timestamp:metadata.timestamps?.[key],values:a.flatMap(v=>v.values)});
 const dataset={schema:"scanit.rf.phantom.v1",source:metadata.source,subject:metadata.subject,quantity:"complex-s-parameter",complexConvention:"re+jim",referenceImpedanceOhm:50,geometry:metadata.geometry,calibration:metadata.calibration,frequenciesHz:freq,pairs,sweeps:{reference:pack(r,"reference"),scan:pack(s,"scan"),repeat:pack(p,"repeat")}};
 const result=validateDataset(dataset);if(!result.ok)throw Error(result.errors.join("; "));
 return dataset;
}
export { parseS2P,fromS2P };
