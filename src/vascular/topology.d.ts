import type { MaskCell } from './geometry';
export type Point={x:number;z:number};
export type TopologyResult={points:Point[];ends:Point[];junctions:Point[];cycleRank:number;maskComponents:number;skeletonComponents:number;largestMaskFraction:number;length:number;area:number;width:number|null;extent:number|null;axisRatio:number|null;pruned:number};
export function topology(cells:MaskCell[]):TopologyResult;
