export type DatasetSummary={source:'synthetic'|'measured-phantom';antennas:number;pairs:number;frequencies:number;observations:number;minHz:number;maxHz:number;deltaRms:number;repeatRms:number;refRms:number;deltaToRepeat:number|null};
export type DatasetValidation={ok:false;errors:string[]}|{ok:true;errors:string[];warnings:string[];summary:DatasetSummary};
export function validateDataset(input:unknown):DatasetValidation;
export const example:unknown;
