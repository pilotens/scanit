import type {TissueVolumeSweep} from './tissue-volume';
import type {RegionSeed} from './refine-regions';
export type AdaptiveOptions={trainSources?:number[];validationSources?:number[];maxRegions?:number;passes?:number;minGain?:number;shortlist?:number;maxRegionCells?:number;shapePenalty?:number};
export type AdaptiveDiscovery={reason:'weak-residual'|'experimental-seeds'|'no-supported-seed';regions:RegionSeed[];history:{action:'add'|'relocate'|'grow'|'shrink'|'exchange'|'merge';count:number;trainFit:number}[];trainingReal:number};
export function adaptiveSeeds(ref:TissueVolumeSweep,measured:TissueVolumeSweep,options?:AdaptiveOptions):AdaptiveDiscovery;
