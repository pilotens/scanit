export type CarrierFrame={t:number;amplitude:number;phase:number;unwrapped:number;delta:number;rms:number;carrierFraction:number};
export type CarrierResult={schema:'scanit.acoustic.carrier.v1';sampleRate:number;carrierHz:number;windowSamples:number;frameRate:number;duration:number;status:'carrier-observed'|'carrier-not-established'|'clipping';medianAmplitude:number;medianFraction:number;rms:number;clippedFraction:number;frames:CarrierFrame[];scope:string};
export function decodeWav(bytes:Uint8Array):{samples:Float32Array;sampleRate:number};
export function analyzeCarrier(samples:Float32Array,sampleRate:number,options?:{carrierHz?:number;windowSeconds?:number}):CarrierResult;
