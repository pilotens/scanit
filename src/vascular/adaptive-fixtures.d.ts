import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
import type {RegionSeed} from './refine-regions';
export function adaptiveFixture(kind?:'pair'|'irregular'|'null'):TissueVolumePatch[];
export function adaptiveDice(regions:RegionSeed[],truth:TissueVolumePatch[]):number|null;
export function addSyntheticNoise(ref:TissueVolumeSweep,scan:TissueVolumeSweep,level:number,seed?:number):TissueVolumeSweep;
export function adaptiveMetrics(regions:RegionSeed[],truth:TissueVolumePatch[]):{dice:number|null;centroidError:number|null;components:number;truthComponents:number};
