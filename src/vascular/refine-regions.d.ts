import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
export type RegionSeed={id:string;cells:{x:number;y:number;z:number}[];de:number;ds:number};
export type RegionCoefficients={id:string;de:number;ds:number};
export type RegionRefinement={reason:'weak-residual'|'no-improvement'|'validation-degraded'|'experimental-refinement';regions:RegionCoefficients[];cells:TissueVolumePatch[];history:{iteration:number;regions:RegionCoefficients[];trainFit:number;validationFit:number}[];diagnostics:{iteration:number;parameters:number;trainingReal:number;effectiveDimension:number;ridge:number}[];trainSources:number[];validationSources:number[];pruning?:{removed:string[];proposed:string[];accepted:boolean}};
export function refineRegions(measured:TissueVolumeSweep,regions:RegionSeed[],options?:{trainSources?:number[];validationSources?:number[];iterations?:number;ridge?:number;pruneThreshold?:number}):RegionRefinement;
