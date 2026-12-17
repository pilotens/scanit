// Conditional model ambiguity gate; error budget is declared, not estimated or calibrated.
function compareHypotheses(results,{relativeTolerance=.12,distinctDice=.8}={}){
 if(!Array.isArray(results)||results.length<2||results.length>8||!Number.isFinite(relativeTolerance)||relativeTolerance<=0||relativeTolerance>1||!Number.isFinite(distinctDice)||distinctDice<=0||distinctDice>1)throw Error("Invalid hypothesis comparison");
 const first=results[0];
 for(const r of results)if(!r||!Array.isArray(r.cells)||!Array.isArray(r.history)||JSON.stringify(r.trainSources)!==JSON.stringify(first.trainSources)||JSON.stringify(r.validationSources)!==JSON.stringify(first.validationSources))throw Error("Incompatible refinement reports");
 const mask=r=>new Set(r.cells.map(p=>[p.x,p.y,p.z].join(",")));
 const dice=(a,b)=>{const x=mask(a),y=mask(b);return x.size+y.size?2*[...x].filter(k=>y.has(k)).length/(x.size+y.size):1;};
 const scores=results.map((r,index)=>{
  const last=r.history.at(-1),train=last?.trainFit,validation=last?.validationFit;
  const valid=r.cells.length>0&&Number.isFinite(train)&&Number.isFinite(validation)&&train<=1+1e-9&&validation<=1+1e-9;
  return {index,trainResidual:valid?Math.sqrt(Math.max(0,1-train)):null,validationResidual:valid?Math.sqrt(Math.max(0,1-validation)):null};
 });
 const ranked=scores.filter(s=>s.trainResidual!==null).sort((a,b)=>a.trainResidual-b.trainResidual);
 if(!ranked.length)return {status:"no-supported-hypothesis",candidateIndex:null,scores,alternatives:[],relativeTolerance,distinctDice};
 const best=ranked[0];
 // Training-only selection. Validation can veto, not select a replacement.
 if(best.trainResidual>relativeTolerance||best.validationResidual>relativeTolerance)return {status:"no-supported-hypothesis",candidateIndex:null,scores,alternatives:[],relativeTolerance,distinctDice};
 const alternatives=ranked.slice(1).filter(s=>s.trainResidual<=relativeTolerance&&s.validationResidual<=relativeTolerance&&dice(results[best.index],results[s.index])<distinctDice).map(s=>({index:s.index,dice:dice(results[best.index],results[s.index])}));
 return {status:alternatives.length?"ambiguous":"conditional-candidate",candidateIndex:alternatives.length?null:best.index,scores,alternatives,relativeTolerance,distinctDice};
}

function materialHypothesisFixture(grid,kind="x"){
 if(!["x","y","null"].includes(kind))throw Error("Invalid synthetic scenario");
 const mask=axis=>grid.filter(p=>p.z===0&&(axis==="x"?p.y===0&&Math.abs(p.x)<=4:p.x===0&&Math.abs(p.y)<=4)).map(({x,y,z})=>({x,y,z}));
 return {truth:kind==="null"?[]:mask(kind).map(p=>({...p,de:5,ds:.3})),seeds:["x","y"].map(axis=>mask(axis).map(p=>({...p,de:2,ds:.1})))};
}
export {compareHypotheses,materialHypothesisFixture};
