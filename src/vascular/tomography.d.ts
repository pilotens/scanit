import type { ImagingSystem, Inclusion } from './fullwave';
export type Candidate={x:number;z:number;value:number;amp:number;stable:boolean};
export type TomographyCell={x:number;z:number;value:number;amp:number;agreement:number};
export type TomographyResult={relative:number;fit:number;evenFit:number;oddFit:number;cells:TomographyCell[];peaks:Candidate[];accepted:Candidate[];reason:'weak-residual'|'poor-fit'|'unstable'|'candidates'};
export function assessMulti(system:ImagingSystem):TomographyResult;
export function matchTargets(result:TomographyResult,targets:Inclusion[],tolerance?:number):{matched:number;missed:number;extra:number;pairs:{target:number;candidate:number;error:number}[];meanError:number|null};
