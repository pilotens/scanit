export type VolumeTarget={x:number;y:number;z:number;r:number;delta:number};
export type Position3D={x:number;y:number;z:number};
export type VolumeSweep={frequency:number;dx:number;dt:number;steps:number;sensors:Position3D[];grid:Position3D[];data:Float64Array[];fields:Float64Array[];finite:boolean};
export type VolumeCell=Position3D&{score:number;sensitivity:number};
export type VolumeResult={cells:VolumeCell[];peak:VolumeCell;relative:number;channels:number;accepted:boolean;reason:'weak-residual'|'low-coherence'|'candidate'};
export function volumeSweep(options?:{target?:VolumeTarget|null;collect?:boolean;frequency?:1.5|2;steps?:number}):VolumeSweep;
export function volumeImage(ref:VolumeSweep,scan:VolumeSweep,options?:{noise?:number;seed?:number}):VolumeResult;
