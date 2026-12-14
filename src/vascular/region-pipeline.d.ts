import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
import type {RegionRefinement} from './refine-regions';
import type {RegionDiscovery} from './discover-regions';
export type RegionDecision={status:'no-supported-region'|'training-veto'|'validation-veto'|'conditional-support';relativeTolerance:number;trainResidual:number|null;validationResidual:number|null;candidate:TissueVolumePatch[]};
export function evaluateRegionResult(result:Pick<RegionRefinement,'history'|'cells'|'reason'>,options?:{relativeTolerance?:number}):RegionDecision;
export function discoverAndRefine(ref:TissueVolumeSweep,measured:TissueVolumeSweep,options?:{trainSources?:number[];validationSources?:number[];maxRegions?:number;minGain?:number;iterations?:number;pruneThreshold?:number;relativeTolerance?:number}):{discovery:RegionDiscovery;refinement:RegionRefinement|null;decision:RegionDecision};
