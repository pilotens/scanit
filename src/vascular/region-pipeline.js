// Conditional pipeline from training-only approximate discovery to exact regional refinement.
import {discoverRegionSeeds} from './discover-regions.js';
import {refineRegions} from './refine-regions.js';
function evaluateRegionResult(result,{relativeTolerance=.12}={}){
 if(!Number.isFinite(relativeTolerance)||relativeTolerance<=0||relativeTolerance>1||!result||!Array.isArray(result.history)||!Array.isArray(result.cells))throw Error("Invalid region gate");
 const h=result.history.at(-1),tr=h?.trainFit,va=h?.validationFit;
 const valid=Number.isFinite(tr)&&Number.isFinite(va)&&tr<=1+1e-9&&va<=1+1e-9&&result.cells.length>0;
 const trainResidual=valid?Math.sqrt(Math.max(0,1-tr)):null,validationResidual=valid?Math.sqrt(Math.max(0,1-va)):null;
 const status=!valid?"no-supported-region":trainResidual>relativeTolerance?"training-veto":validationResidual>relativeTolerance||result.reason==="validation-degraded"?"validation-veto":"conditional-support";
 return {status,relativeTolerance,trainResidual,validationResidual,candidate:status==="conditional-support"?result.cells:[]};
}

function discoverAndRefine(ref,measured,{trainSources=[0],validationSources=[1],maxRegions=3,minGain=.015,iterations=1,pruneThreshold=.05,relativeTolerance=.12}={}){
 const discovery=discoverRegionSeeds(ref,measured,{trainSources,validationSources,maxRegions,minGain});
 if(!discovery.regions.length)return {discovery,refinement:null,decision:evaluateRegionResult({history:[],cells:[]},{relativeTolerance})};
 const refinement=refineRegions(measured,discovery.regions,{trainSources,validationSources,iterations,pruneThreshold});
 return {discovery,refinement,decision:evaluateRegionResult(refinement,{relativeTolerance})};
}
export {evaluateRegionResult,discoverAndRefine};
