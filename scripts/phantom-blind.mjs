import {readFile,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runBlindBatch,scoreBlindBatch} from '../src/vascular/blind-phantom.js';
import {calibrationFixture} from '../src/vascular/calibrated-inverse.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function load(path){if((await stat(path)).size>64*1024*1024)throw Error('Input exceeds 64 MiB');const bytes=await readFile(path);if(bytes.length>64*1024*1024)throw Error('Input exceeds 64 MiB');return {bytes,value:JSON.parse(bytes.toString('utf8')),sha256:hash(bytes)};}
async function save(path,value){const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');await writeFile(path,bytes,{flag:'wx'});return hash(bytes);}
const [command,...args]=process.argv.slice(2);
if(command==='predict'&&args.length===2){
 const input=await load(args[0]),prediction=runBlindBatch(input.value);
 const predictionSha256=await save(args[1],{...prediction,batchSha256:input.sha256});
 console.log(JSON.stringify({predictionSha256,batchSha256:input.sha256,source:prediction.source,note:'Record prediction digest independently before releasing truth. No proof of blinding.'}));
}else if(command==='score'&&args.length===4){
 const prediction=await load(args[0]);
 if(!/^[a-f0-9]{64}$/.test(args[1])||prediction.sha256!==args[1])throw Error('Prediction SHA-256 does not match independently recorded digest');
 const truth=await load(args[2]),report=scoreBlindBatch(prediction.value,truth.value);
 await save(args[3],{...report,predictionSha256:prediction.sha256,truthSha256:truth.sha256,batchSha256:prediction.value.batchSha256??null});
 console.log(JSON.stringify({source:report.source,passed:report.passed,total:report.total,allCasesPass:report.allCasesPass,scope:report.scope}));
 if(!report.allCasesPass)process.exitCode=1;
}else if(command==='fixture'&&args.length===2){
 const fixtures=['target','double','null','unknown'].map(kind=>({kind,...calibrationFixture(kind)}));
 const batch={schema:'scanit.rf.blind-batch.v1',library:fixtures[0].library,criteria:{pointThreshold:.5,maxErrorMm:4,minPointF1:.8},cases:fixtures.map(({scan},i)=>({id:'case-'+i,scan}))};
 const truth={schema:'scanit.rf.blind-truth.v1',source:'synthetic',frame:fixtures[0].scan.geometry.frame,cases:fixtures.map(({kind,truth},i)=>({id:'case-'+i,kind:kind==='double'?'target':kind==='unknown'?'out-of-domain':kind,points:truth}))};
 await save(args[0],batch);await save(args[1],truth);
 console.log('Created deterministic synthetic fixture; not a genuinely independent blind experiment.');
}else throw Error('Usage: phantom-blind.mjs fixture batch.json truth.json | predict batch.json predictions.json | score predictions.json sha256 truth.json score.json');
