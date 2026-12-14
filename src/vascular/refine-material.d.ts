import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
export type RefinementStep={iteration:number;de:number;ds:number;trainFit:number;validationFit:number};
export type MaterialRefinement={cells:TissueVolumePatch[];history:RefinementStep[];trainSources:number[];validationSources:number[];reason:'weak-residual'|'no-improvement'|'validation-degraded'|'experimental-refinement'};
export function refineMaterial(measured:TissueVolumeSweep,seed:TissueVolumePatch[],options?:{trainSources?:number[];validationSources?:number[];iterations?:number}):MaterialRefinement;
