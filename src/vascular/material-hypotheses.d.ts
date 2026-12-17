import type {MaterialRefinement} from './refine-material';
import type {TissueVolumePatch} from './tissue-volume';
export type HypothesisDecision={status:'ambiguous'|'conditional-candidate'|'no-supported-hypothesis';candidateIndex:number|null;scores:{index:number;trainResidual:number|null;validationResidual:number|null}[];alternatives:{index:number;dice:number}[];relativeTolerance:number;distinctDice:number};
export function compareHypotheses(results:MaterialRefinement[],options?:{relativeTolerance?:number;distinctDice?:number}):HypothesisDecision;
export function materialHypothesisFixture(grid:{x:number;y:number;z:number}[],kind?:'x'|'y'|'null'):{truth:TissueVolumePatch[];seeds:TissueVolumePatch[][]};
