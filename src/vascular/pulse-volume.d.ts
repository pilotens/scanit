import type { VolumeTarget,Position3D } from './volume';
export type PulsePatch=Position3D&{de:number};
export type PulseVolumeSweep={freqs:number[];dx:number;dt:number;steps:number;sensors:Position3D[];grid:Position3D[];data:Float64Array[][];fields:Float64Array[][];finite:boolean};
export function pulseVolume(options?:{target?:VolumeTarget|null;collect?:boolean;steps?:number;contrast?:PulsePatch[]}):PulseVolumeSweep;
