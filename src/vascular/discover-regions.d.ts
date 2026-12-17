import type {TissueVolumeSweep} from './tissue-volume';
import type {RegionSeed} from './refine-regions';
export type RegionDiscovery={reason:'weak-residual'|'experimental-seeds'|'no-supported-seed';regions:RegionSeed[];history:{count:number;trainFit:number}[];trainingReal:number};
export function discoverRegionSeeds(ref:TissueVolumeSweep,measured:TissueVolumeSweep,options?:{trainSources?:number[];validationSources?:number[];maxRegions?:number;minGain?:number}):RegionDiscovery;
