import type {Position3D} from './volume';
export type TissueVolumeTarget=Position3D&{r:number;material:'blood'|'heart'|'bone'|'fat'};
export type TissueVolumePatch=Position3D&{de:number;ds:number};
export type VolumePort=Position3D&{site:number;pol:'x'|'y'|'z'};
export type TissueVolumeSweep={array:'standard'|'polarized';ports:VolumePort[];sources:number[];freqs:number[];dx:number;dt:number;steps:number;spacing:4|8;sensors:Position3D[];grid:(Position3D&{material:string})[];data:Float64Array[][];fields:Float64Array[][];finite:boolean};
export function tissueVolume(options?:{target?:TissueVolumeTarget|null;collect?:boolean;steps?:number;contrast?:TissueVolumePatch[];spacing?:4|8;array?:'standard'|'polarized';sources?:number[]|null}):TissueVolumeSweep;
