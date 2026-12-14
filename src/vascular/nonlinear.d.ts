import type { TissueSweep,ContrastPatch,Shape } from './tissue-wave';
import type { narrowSweep } from './tissue-wave';
export type FitHistory={iteration:number;train:number;holdout:number;step:number};
export type NonlinearResult={state:ContrastPatch[];history:FitHistory[];residual:number;reason:'weak-residual'|'reference-mismatch'|'no-improvement'|'holdout-not-improved'|'insufficient-fit'|'experimental-fit';accepted:boolean;channels:number;trainChannels:number;holdoutChannels:number};
export type BackgroundScore={fatMm:number;train:number;holdout:number};
export function nonlinearFit(sweep:typeof narrowSweep,measured:TissueSweep,options?:{iterations?:number;lambda?:number;referenceFatMm?:number}):NonlinearResult;
export function calibrateBackground(sweep:typeof narrowSweep,measured:TissueSweep,options?:{candidates?:number[];nominal?:number}):{scores:BackgroundScore[];selected:BackgroundScore;nominal:number};
export function assessContrast(result:NonlinearResult,truth:Shape|null):{peak:ContrastPatch&{magnitude:number};centerError:number|null;dice:number|null};
