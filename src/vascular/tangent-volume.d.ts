import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
export type TangentSweep=TissueVolumeSweep&{derivative:Float64Array[][]};
export function tangentVolume(options:{steps?:number;spacing?:4|8;array?:'standard'|'polarized';direction:TissueVolumePatch[];sources?:number[];contrast?:TissueVolumePatch[]}):TangentSweep;
