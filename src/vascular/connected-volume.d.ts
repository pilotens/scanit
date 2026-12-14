import type {TissueVolumeSweep,TissueVolumePatch} from './tissue-volume';
import type {PortDiagnostics} from './polarized-volume';
export type ConnectedFit={accepted:boolean;reason:string;relative:number;cells:TissueVolumePatch[];trainFit:number;holdoutFit:number;diagnostics:PortDiagnostics;complexity?:number};
export type MaskTopology={components:number;endpoints:number;junctionVoxels:number;voxels:number};
export function fitConnected(ref:TissueVolumeSweep,scan:TissueVolumeSweep,options?:{beamWidth?:number;maxVoxels?:number;complexity?:number;mode?:'standard'|'polarized'}):ConnectedFit;
export function connectedMetrics(result:ConnectedFit,truth:TissueVolumePatch[]):{dice:number|null;centroidError:number|null};
export function maskTopology(cells:TissueVolumePatch[]):MaskTopology;
export function connectedFixture(grid:TissueVolumeSweep['grid'],kind:'elongated'|'branch'|'double'|'null'):TissueVolumePatch[];
