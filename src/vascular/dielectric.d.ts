export type Material='air'|'skin'|'fat'|'muscle'|'blood'|'bone'|'lung'|'heart'|'aorta';
export type Dielectric={er:number;sigma:number;loss:number;attenuationDbCm:number;wavelengthMm:number};
export function dielectric(name:Material,fGHz:number):Dielectric;
export function pathLoss(layers:{material:Material;mm:number}[],fGHz:number):number;
