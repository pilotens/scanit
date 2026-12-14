import type {Material} from './dielectric';
export type Shape={x:number;z:number;rx:number;rz:number;material:Material};
export type Layout='layers'|'thorax';
export type TissueSweep={layout:Layout;fatMm:number;dx:number;dt:number;cycles:number;freqs:number[];ax:number[];grid:{x:number;z:number;material:Material}[];data:Float64Array[][];fields:Float64Array[][];finite:boolean};
export type TissueCell={x:number;z:number;score:number;sensitivity:number;weighted:number};
export type TissueImage={cells:TissueCell[];peak:TissueCell;weightedPeak:TissueCell;relative:number;channels:number;detected:boolean;accepted:boolean;reason:'weak-residual'|'reference-mismatch'|'low-coherence'|'depth-unstable'|'candidate'};
export function phantomMaterial(x:number,z:number,layout:Layout,shapes:Shape[],fatMm:number):Material;
export function narrowSweep(options?:{layout?:Layout;shapes?:Shape[];fatMm?:number;dx?:1|2;freqs?:number[];cycles?:number;collect?:boolean}):TissueSweep;
export function narrowImage(ref:TissueSweep,scan:TissueSweep,options?:{noise?:number;seed?:number}):TissueImage;
