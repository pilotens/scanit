import type {TissueVolumeSweep} from './tissue-volume';
import type {TissueVolumeCell} from './tissue-volume-inverse';
export type PortDiagnostics={observations:number;trainReal:number;holdoutReal:number;parameters:number;effectiveRank:number;reciprocityError:number};
export type PortFit={cells:TissueVolumeCell[];peak:TissueVolumeCell;spacing:4|8;relative:number;reason:'weak-residual'|'insufficient-fit'|'holdout-not-improved'|'experimental-fit';accepted:boolean;trainFit:number;holdoutFit:number;diagnostics:PortDiagnostics};
export function fitPortSystem(ref:TissueVolumeSweep,scan:TissueVolumeSweep,options?:{mode?:'standard'|'polarized';noise?:number;seed?:number;lambda?:number;sparsity?:number}):PortFit;
