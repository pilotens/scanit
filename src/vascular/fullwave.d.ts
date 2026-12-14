export type Inclusion={x:number;z:number;r:number;delta:number};
export type Sweep={background:string;dx:number;dt:number;steps:number;ax:number[];freqs:number[];grid:{x:number;z:number;eps:number}[];sourceSpectrum:number[][];fields:Float64Array[][];data:Float64Array[][];finite:boolean};
export type ImageCell={x:number;z:number;score:number};
export type WaveImage={cells:ImageCell[];peak:ImageCell;relativeResidual:number;rawRelativeResidual:number;nuisanceRank:number;detected:boolean;channels:number};
export function sweep(options?:{background?:'uniform'|'layered';target?:Inclusion|null;targets?:Inclusion[]|null;dx?:1|2;steps?:number;collect?:boolean;layerShift?:number}):Sweep;
export function imageFromSweeps(ref:Sweep,scan:Sweep,options?:{noise?:number;seed?:number;nuisance?:Sweep[]}):WaveImage;
export function evaluate(image:WaveImage,target:Inclusion|null):{error:number|null;dice:number|null;correctNegative:boolean|null};

export type ImagingSystem={y:number[];kernels:number[][];channels:{tx:number;rx:number;k:number}[];grid:Sweep['grid'];energy:number;refEnergy:number;rawEnergy:number;nuisanceRank:number};
export function prepareImaging(ref:Sweep,scan:Sweep,options?:{noise?:number;seed?:number;nuisance?:Sweep[]}):ImagingSystem;
