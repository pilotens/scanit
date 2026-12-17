import type {Material} from './dielectric';
import type {TissueSweep,TissueCell,TissueImage} from './tissue-wave';
export type PhysicalImage=Omit<TissueImage,'detected'>&{material:Material};
export type AmbiguityCell={x:number;z:number;ambiguity:number;sensitivity:number;defined:boolean};
export type AmbiguityResult={cells:AmbiguityCell[];median:number|null;defined:number};
export function physicalImage(ref:TissueSweep,scan:TissueSweep,options?:{material?:Material;noise?:number;seed?:number}):PhysicalImage;
export function ambiguityMap(ref:TissueSweep,material?:Material):AmbiguityResult;
