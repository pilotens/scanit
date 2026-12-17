export type CalibratedCell={x:number;y:number;z:number;coefficient:number;value:number};
export type CalibratedResult={source:'synthetic'|'measured-phantom';probe:string;reason:'weak-residual'|'poor-fit'|'holdout-failed'|'ambiguous'|'experimental-fit';accepted:boolean;trainFit:number;holdoutFit:number;ambiguity:number|null;deltaToRepeat:number;trainObservations:number;holdoutObservations:number;cells:CalibratedCell[]};
export function calibratedImage(scan:unknown,library:unknown):CalibratedResult;
export function calibrationFixture(kind?:'target'|'double'|'null'|'mismatch'|'unknown'):{scan:unknown;library:unknown;truth:{x:number;y:number;z:number}[]};
