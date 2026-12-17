import type {TissueVolumeSweep} from './tissue-volume';
import type {AdaptiveOptions,AdaptiveDiscovery} from './adaptive-regions';
import type {RegionDecision} from './region-pipeline';
export function verifyAdaptive(ref:TissueVolumeSweep,measured:TissueVolumeSweep,options?:AdaptiveOptions&{relativeTolerance?:number}):{discovery:AdaptiveDiscovery;decision:RegionDecision&{trainingReal?:number;validationReal?:number}};
