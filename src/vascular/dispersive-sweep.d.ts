import type {TissueSweep,Layout,Shape,ViewGeometry,ContrastPatch} from './tissue-wave';
export function dispersiveSweep(options?:{layout?:Layout;shapes?:Shape[];fatMm?:number;dx?:1|2;freqs?:number[];cycles?:number;collect?:boolean;view?:ViewGeometry;contrast?:ContrastPatch[]}):TissueSweep & {solver:'ade-pulse-v1'};
