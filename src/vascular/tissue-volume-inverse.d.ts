import type {TissueVolumeSweep,TissueVolumeTarget,TissueVolumePatch} from './tissue-volume';
export type TissueVolumeCell=TissueVolumePatch&{magnitude:number};
export type TissueVolumeFit={cells:TissueVolumeCell[];peak:TissueVolumeCell;history:{iteration:number;train:number;holdout:number}[];relative:number;reason:'weak-residual'|'no-improvement'|'holdout-not-improved'|'insufficient-fit'|'experimental-fit';accepted:boolean;channels:number;spacing:4|8};
export function fitTissueVolume(measured:TissueVolumeSweep,options?:{iterations?:number;spacing?:4|8;noise?:number;seed?:number}):TissueVolumeFit;
export function assessTissueVolume(result:TissueVolumeFit,target:TissueVolumeTarget|null):{error:number|null;dice:number|null};

export function commonLatticeDice(result:Pick<TissueVolumeFit,'spacing'|'peak'|'cells'>,target:TissueVolumeTarget|null):number|null;
