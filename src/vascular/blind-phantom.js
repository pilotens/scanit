// Separate prediction and truth scoring for declared non-human phantom data. Blindness depends on independent protocol custody.
import {calibratedImage} from './calibrated-inverse.js';
function runBlindBatch(batch){
 const plain=v=>v&&typeof v==="object"&&!Array.isArray(v);
 if(!plain(batch)||batch.schema!=="scanit.rf.blind-batch.v1"||Object.keys(batch).some(k=>!["schema","library","cases","criteria"].includes(k))||!Array.isArray(batch.cases)||batch.cases.length<1||batch.cases.length>64||!plain(batch.criteria))throw Error("Invalid blind batch");
 const c=batch.criteria;
 if(Object.keys(c).some(k=>!["pointThreshold","maxErrorMm","minPointF1"].includes(k))||![c.pointThreshold,c.maxErrorMm,c.minPointF1].every(Number.isFinite)||c.pointThreshold<=0||c.pointThreshold>1||c.maxErrorMm<=0||c.maxErrorMm>20||c.minPointF1<=0||c.minPointF1>1)throw Error("Invalid predeclared criteria");
 const ids=new Set(),cases=[],source=batch.cases[0]?.scan?.source,frame=batch.cases[0]?.scan?.geometry?.frame;
 if(!["synthetic","measured-phantom"].includes(source)||typeof frame!=="string"||!frame.trim())throw Error("Invalid source or coordinate frame");
 for(const item of batch.cases){
  if(!plain(item)||Object.keys(item).some(k=>!["id","scan"].includes(k))||typeof item.id!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(item.id)||ids.has(item.id)||item.scan?.source!==source||item.scan?.geometry?.frame!==frame)throw Error("Invalid or incompatible blind case");
  ids.add(item.id);
  try{
   const r=calibratedImage(item.scan,batch.library);
   const points=r.accepted?r.cells.filter(p=>p.value>=c.pointThreshold).map(({x,y,z,value})=>({x,y,z,value})):[];
   cases.push({id:item.id,status:r.accepted?"candidate":"abstain",reason:r.reason,points,trainFit:r.trainFit,holdoutFit:r.holdoutFit});
  }catch(e){cases.push({id:item.id,status:"invalid",reason:e instanceof Error?e.message:"Invalid dataset",points:[]});}
 }
 return {schema:"scanit.rf.blind-predictions.v1",source,frame,criteria:{...c},algorithm:"calibrated-library-v1",cases};
}

function scoreBlindBatch(predictions,truth){
 const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=10000;
 const points=p=>Array.isArray(p)&&p.length<=128&&p.every(point)&&new Set(p.map(v=>[v.x,v.y,v.z].join(","))).size===p.length;
 const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(id);
 if(!predictions||predictions.schema!=="scanit.rf.blind-predictions.v1"||predictions.algorithm!=="calibrated-library-v1"||!["synthetic","measured-phantom"].includes(predictions.source)||typeof predictions.frame!=="string"||!predictions.frame.trim()||!Array.isArray(predictions.cases)||!predictions.cases.length||predictions.cases.length>64||!truth||truth.schema!=="scanit.rf.blind-truth.v1"||truth.source!==predictions.source||truth.frame!==predictions.frame||!Array.isArray(truth.cases)||truth.cases.length!==predictions.cases.length)throw Error("Invalid or incompatible blind score input");
 const c=predictions.criteria;
 if(!c||![c.pointThreshold,c.maxErrorMm,c.minPointF1].every(Number.isFinite)||c.pointThreshold<=0||c.pointThreshold>1||c.maxErrorMm<=0||c.maxErrorMm>20||c.minPointF1<=0||c.minPointF1>1)throw Error("Invalid frozen criteria");
 const byId=new Map();
 for(const t of truth.cases){
  if(!t||!validId(t.id)||byId.has(t.id)||!["target","null","out-of-domain"].includes(t.kind)||!points(t.points)||(t.kind==="null"?t.points.length!==0:t.points.length===0))throw Error("Invalid truth case");
  byId.set(t.id,t);
 }
 const seen=new Set(),results=[];
 for(const p of predictions.cases){
  if(!p||!validId(p.id)||seen.has(p.id)||!byId.has(p.id)||!["candidate","abstain","invalid"].includes(p.status)||!points(p.points)||(p.status!=="candidate"&&p.points.length!==0))throw Error("Invalid prediction case");
  seen.add(p.id);const t=byId.get(p.id);
  if(p.status==="invalid"){results.push({id:p.id,kind:t.kind,pass:false,status:"invalid",matched:0,predicted:p.points.length,actual:t.points.length,pointF1:null,maxMatchedErrorMm:null});continue;}
  if(t.kind!=="target"){
   results.push({id:p.id,kind:t.kind,pass:p.status==="abstain",status:p.status,matched:0,predicted:p.points.length,actual:t.points.length,pointF1:null,maxMatchedErrorMm:null});continue;
  }
  const edges=p.points.map(q=>t.points.map((r,j)=>({j,d:Math.hypot(q.x-r.x,q.y-r.y,q.z-r.z)})).filter(e=>e.d<=c.maxErrorMm).sort((a,b)=>a.d-b.d||a.j-b.j));
  const owner=Array(t.points.length).fill(-1);
  function augment(i,visited){for(const e of edges[i]){if(visited.has(e.j))continue;visited.add(e.j);if(owner[e.j]<0||augment(owner[e.j],visited)){owner[e.j]=i;return true;}}return false;}
  for(let i=0;i<edges.length;i++)augment(i,new Set());
  const matches=owner.flatMap((i,j)=>i<0?[]:[Math.hypot(p.points[i].x-t.points[j].x,p.points[i].y-t.points[j].y,p.points[i].z-t.points[j].z)]);
  const matched=matches.length,f1=2*matched/(p.points.length+t.points.length);
  results.push({id:p.id,kind:t.kind,pass:p.status==="candidate"&&f1>=c.minPointF1,status:p.status,matched,predicted:p.points.length,actual:t.points.length,pointF1:f1,maxMatchedErrorMm:matched?Math.max(...matches):null});
 }
 const counts={target:0,null:0,"out-of-domain":0};for(const r of results)counts[r.kind]++;
 return {schema:"scanit.rf.blind-score.v1",source:predictions.source,frame:predictions.frame,criteria:{...c},cases:results,counts,passed:results.filter(r=>r.pass).length,total:results.length,allCasesPass:results.every(r=>r.pass),scope:"Point localization only, not geometric shape, metrological uncertainty, physical or clinical acceptance."};
}
export {runBlindBatch,scoreBlindBatch};
