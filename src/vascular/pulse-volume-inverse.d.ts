import type { PulsePatch,PulseVolumeSweep } from './pulse-volume';
export type PulseFit={state:PulsePatch[];peak:PulsePatch;history:{iteration:number;train:number;holdout:number}[];relative:number;reason:'weak-residual'|'no-improvement'|'holdout-not-improved'|'insufficient-fit'|'experimental-fit';accepted:boolean;channels:number};
export function fitVolume(measured:PulseVolumeSweep,options?:{iterations?:number}):PulseFit;
