import type {TissueVolumeSweep,TissueVolumeTarget} from './tissue-volume';
import type {PortDiagnostics} from './polarized-volume';
export type CompactCandidate={x:number;y:number;z:number;r:number;de:number;ds:number};
export type CompactResult={accepted:boolean;reason:string;relative:number;candidate:CompactCandidate|null;trainFit:number;holdoutFit:number;ambiguity?:number|null;diagnostics:PortDiagnostics};
export function fitCompact(ref:TissueVolumeSweep,scan:TissueVolumeSweep,options?:{mode?:'standard'|'polarized';radii?:number[]}):CompactResult;
export function compactDice(candidate:CompactCandidate|null,target:TissueVolumeTarget|null):number|null;
