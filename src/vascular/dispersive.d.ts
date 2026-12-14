import type {Material} from './dielectric';
export type DispersiveRun={dt:number;dx:number;mode:'pulse'|'tone';frequency:number;layout:'slab'|'uniform-air';material:Material;frozen:boolean;durationNs:number;src:number[];traces:number[][];finite:boolean;maxField:number};
export type Complex={re:number;im:number};
export function dispersiveRun(options?:{mode?:'pulse'|'tone';frequency?:.6|1|1.4;material?:Material;layout?:'slab'|'uniform-air';frozen?:boolean;durationNs?:number;dx?:1|2}):DispersiveRun;
export function transfer(run:DispersiveRun,f:number):Complex[];
export function relativeDifference(a:Complex[],b:Complex[]):number;
