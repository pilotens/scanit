import type {TissueVolumeSweep} from './tissue-volume';
import type {PortFit} from './polarized-volume';
export function fitTV(ref:TissueVolumeSweep,scan:TissueVolumeSweep,options?:{mode?:'standard'|'polarized';tv?:number;ridge?:number;iterations?:number}):PortFit & {tv:number;ridge:number};
