import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { MotionWaveform } from '@/components/MotionWaveform.web';
import { summarizeRepeats, type RepeatEntry } from '@/services/sensors/scgRepeatability';
import { analyzeScg, type ScgReport } from '@/services/sensors/scgAnalysis';
import { analyzeMotionSpectrum, type SpectralReport } from '@/services/sensors/motionSpectrum';
import { analyzeMotion, type MotionPoint, type MotionReport } from '@/services/sensors/motionAnalysis';
import { serializeCompactMeasurement } from '@/services/sensors/measurementExport';
import { CAPTURE_DURATION_MS, CAPTURE_DURATION_SECONDS, MIN_CAPTURE_SECONDS, isCaptureComplete } from '@/services/sensors/captureProtocol';
import { createScreenWakeLock, type ScreenWakeStatus } from '@/services/sensors/screenWakeLock';

type PermissionMotionEvent = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
const REQUESTED_SENSOR_HZ = 200;
const HISTORY_KEY = 'scanit-personal-signal-history-v1';
const WAKE_MESSAGES: Record<ScreenWakeStatus, string> = {
  inactive: '',
  requesting: 'Aktiverar vaken skärm…',
  active: 'Vaken skärm är aktiverad under mätningen.',
  unsupported: 'Automatisk vakenhållning saknas här. Öppna i Safari och välj vid behov ett autolås längre än en minut i telefonens inställningar.',
  unavailable: 'Skärmen kunde inte hållas vaken. Prova utan strömsparläge eller välj ett autolås längre än en minut i telefonens inställningar.',
  hidden: 'Sidan är inte synlig. Skärmen kan inte hållas vaken.',
};
type MultiCapture = {origin:number;gyro:MotionPoint[]};
const emptyMulti=():MultiCapture=>({origin:0,gyro:[]});
function summarizeChannel(p:MotionPoint[], low:number, high:number){
  if(p.length<100)return null;
  const duration=(p[p.length-1]!.t-p[0]!.t)/1000;
  if(duration<15)return null;
  const axes=(['x','y','z'] as const).map(axis=>{
    const mean=p.reduce((a,b)=>a+b[axis],0)/p.length;
    const rms=Math.sqrt(p.reduce((a,b)=>a+(b[axis]-mean)**2,0)/p.length);
    let best=0,frequency:number|null=null;
    for(let f=low;f<=high;f+=1/duration){
      let re=0,im=0;
      for(const q of p){const phase=2*Math.PI*f*(q.t-p[0]!.t)/1000;re+=(q[axis]-mean)*Math.cos(phase);im+=(q[axis]-mean)*Math.sin(phase);}
      const power=(re*re+im*im)/(p.length*p.length);
      if(power>best){best=power;frequency=f;}
    }
    return {axis,rms,frequencyHz:frequency,power:best};
  });
  return {durationSeconds:duration,count:p.length,axes,origin:'unverified mechanical',gaps:p.slice(1).filter((q,i)=>q.t-p[i]!.t>50).length};
}

// Compare independent sensor channels on a common delivery-time grid.
// Never bridge gaps or interpret correlation as physiological validation.
function crossAnalyze(acc:MotionPoint[],gyro:MotionPoint[],scg:ScgReport|null){
  if(acc.length<100||gyro.length<100)return null;
  const start=Math.max(acc[0]!.t,gyro[0]!.t),end=Math.min(acc[acc.length-1]!.t,gyro[gyro.length-1]!.t);
  if(end-start<15000)return null;
  const step=20, axes=['x','y','z'] as const;
  function grid(p:MotionPoint[]){
    let j=0;
    return Array.from({length:Math.floor((end-start)/step)+1},(_,i)=>{
      const t=start+i*step;
      while(j<p.length-2&&p[j+1]!.t<t)j++;
      const a=p[j]!,b=p[j+1]!,dt=b.t-a.t;
      if(dt<=0||dt>50||t<a.t||t>b.t)return null;
      const w=(t-a.t)/dt;
      return axes.map(k=>a[k]+w*(b[k]-a[k]));
    });
  }
  const a=grid(acc),g=grid(gyro);
  function filter(rows:(number[]|null)[],axis:number,low:number,high:number){
    let prev:number|null=null,hp=0,lp=0,age=0;
    const h=1/(1+2*Math.PI*low*step/1000),l=1-Math.exp(-2*Math.PI*high*step/1000);
    return rows.map(row=>{
      if(!row){prev=null;hp=0;lp=0;age=0;return null;}
      const x=row[axis]!;
      if(prev===null){prev=x;return null;}
      hp=h*(hp+x-prev);prev=x;lp+=l*(hp-lp);age++;
      return age*step<Math.max(500,1000/low)?null:lp;
    });
  }
  function corr(x:(number|null)[],y:(number|null)[],lag:number,from:number,to:number){
    let n=0,sx=0,sy=0,xx=0,yy=0,xy=0;
    for(let i=from;i<to;i++){const u=x[i],v=y[i+lag];if(u==null||v==null||i+lag<from||i+lag>=to)continue;n++;sx+=u;sy+=v;xx+=u*u;yy+=v*v;xy+=u*v;}
    const den=Math.sqrt(Math.max(0,(xx-sx*sx/n)*(yy-sy*sy/n)));
    return {r:n>=250&&den>1e-12?(xy-sx*sy/n)/den:null,n};
  }
  function compare(low:number,high:number,maxLag:number){
    const aa=axes.map((_,i)=>filter(a,i,low,high)),gg=axes.map((_,i)=>filter(g,i,low,high));
    const mid=Math.floor(a.length/2);
    let best:{accAxis:number;gyroAxis:number;lag:number;r:number}|null=null;
    for(let x=0;x<3;x++)for(let y=0;y<3;y++)for(let lag=-maxLag;lag<=maxLag;lag++){
      const {r}=corr(aa[x]!,gg[y]!,lag,0,mid);
      if(r!==null&&(!best||Math.abs(r)>Math.abs(best.r)))best={accAxis:x,gyroAxis:y,lag,r};
    }
    if(!best)return null;
    const test=corr(aa[best.accAxis]!,gg[best.gyroAxis]!,best.lag,mid,a.length);
    return {accAxis:axes[best.accAxis]!,gyroAxis:axes[best.gyroAxis]!,lagMs:best.lag*step,trainingCorrelation:best.r,validationCorrelation:test.r,validationPairs:test.n,repeatable:test.r!==null&&Math.abs(best.r)>=.5&&Math.abs(test.r)>=.5&&Math.sign(best.r)===Math.sign(test.r)};
  }
  const mechanical=compare(.8,15,10),respiratory=compare(.1,.5,25);
  const gcg=summarizeChannel(gyro,.7,3);
  const scgHz=scg?.quality==='candidate'&&scg.medianIntervalMs?1000/scg.medianIntervalMs:null;
  const frequencyDifferences=gcg?.axes.map(v=>({axis:v.axis,frequencyHz:v.frequencyHz,differenceHz:scgHz!==null&&v.frequencyHz!==null?Math.abs(v.frequencyHz-scgHz):null}))??[];
  return {overlapSeconds:(end-start)/1000,gridHz:50,pairedCoverage:a.filter((v,i)=>v!==null&&g[i]!==null).length/a.length,mechanical,respiratory,scgCandidateHz:scgHz,frequencyDifferences,warning:'Exploratory correlations; thresholds unvalidated. Shared motion and delivery latency can produce agreement. No diagnosis or verified heart/respiratory rate.'};
}

type Posture = 'supine' | 'reclined45';
type PersonalEntry = {timestamp: string; mode: 'sternum' | 'table'; rms: number; scg: ScgReport | null; referenceBpm: number | null; note: string; posture?: Posture; durationSeconds?: number; requestedDurationSeconds?: number; interrupted?: boolean};

export default function BrowserSensorLab() {
  const [status, setStatus] = useState('Redo för mätning');
  const [report, setReport] = useState<MotionReport | null>(null);
  const [running, setRunning] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [wakeStatus, setWakeStatus] = useState<ScreenWakeStatus>('inactive');
  const [sensorSource, setSensorSource] = useState('DeviceMotion');
  const [elapsed, setElapsed] = useState(0);
  const [captured, setCaptured] = useState<MotionPoint[]>([]);
  const [spectrum, setSpectrum] = useState<SpectralReport | null>(null);
  const [mode, setMode] = useState<'sternum' | 'table'>('sternum');
  const [posture, setPosture] = useState<Posture>('reclined45');
  const [measurementPosture, setMeasurementPosture] = useState<Posture>('reclined45');
  const [captureSeconds, setCaptureSeconds] = useState(0);
  const [captureInterrupted, setCaptureInterrupted] = useState(false);
  const [scg, setScg] = useState<ScgReport | null>(null);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<PersonalEntry[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [measuredReference, setMeasuredReference] = useState<number | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [measurementInfo, setMeasurementInfo] = useState<{timestamp: string; note: string} | null>(null);
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const [repeats, setRepeats] = useState<{sternum: RepeatEntry[]; table: RepeatEntry[]}>({sternum: [], table: []});
  const [controls, setControls] = useState<{sternum?: {motion: MotionReport; spectrum: SpectralReport | null}; table?: {motion: MotionReport; spectrum: SpectralReport | null}}>({});
  const measurementMode = useRef<'sternum' | 'table'>('sternum');
  const postureRef = useRef<Posture>('reclined45');
  const readings = useRef<MotionPoint[]>([]);
  const multi=useRef<MultiCapture>(emptyMulti());
  const [multiResult,setMultiResult]=useState<MultiCapture|null>(null);
  const [crossResult,setCrossResult]=useState<ReturnType<typeof crossAnalyze>>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const active = useRef(false);
  const stopRef = useRef<() => void>(() => {});
  const wakeLock = useRef<ReturnType<typeof createScreenWakeLock> | null>(null);
  const starting = useRef(false);
  const mounted = useRef(false);
  const startGeneration = useRef(0);
  const interrupted = useRef(false);
  const cancelCountdown = useRef<(() => void) | null>(null);
  const interruptRef = useRef<() => void>(() => {});

  useEffect(() => {
    mounted.current = true;
    const wakeApi = navigator.wakeLock;
    const controller = createScreenWakeLock({
      request: wakeApi?.request ? () => wakeApi.request('screen') : null,
      isVisible: () => document.visibilityState === 'visible',
      onStatus: setWakeStatus,
    });
    wakeLock.current = controller;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') interruptRef.current();
      void controller.refresh();
    };
    const onReturn = () => { void controller.refresh(); };
    const onLeave = () => interruptRef.current();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    window.addEventListener('pagehide', onLeave);
    return () => {
      mounted.current = false;
      startGeneration.current++;
      active.current = false;
      starting.current = false;
      cancelCountdown.current?.();
      cleanup.current?.();
      cleanup.current = null;
      controller.dispose();
      if (wakeLock.current === controller) wakeLock.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
      window.removeEventListener('pagehide', onLeave);
    };
  }, []);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(HISTORY_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const safe = parsed.filter((v): v is PersonalEntry =>
            v !== null && typeof v === 'object' && typeof v.timestamp === 'string' &&
            (v.mode === 'sternum' || v.mode === 'table') &&
            typeof v.rms === 'number' && Number.isFinite(v.rms));
          setHistory(safe.slice(-100));
        }
      }
    } catch { setStatus('Kunde inte läsa lokal historik; nya mätningar kan fortfarande göras.'); }
    setHistoryLoaded(true);
  }, []);
  useEffect(() => {
    if (!historyLoaded) return;
    try {
      if(history.length) window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-100)));
      else window.localStorage.removeItem(HISTORY_KEY);
    }
    catch { setStatus('Lokal lagring är otillgänglig. Exportera resultaten för att behålla dem.'); }
  }, [history, historyLoaded]);
  useEffect(() => {
    const clear = () => {
      interruptRef.current();
      setHistory([]); setControls({}); setRepeats({sternum:[],table:[]});
      readings.current=[]; multi.current=emptyMulti();
      setNote(''); setReference(''); setReport(null); setMeasurementInfo(null); setCaptured([]);
      setScg(null); setCrossResult(null); setMultiResult(null); setSpectrum(null);
      setManualCopy(null); setCopyStatus(''); setStatus('Sparade mätningar rensades.');
    };
    const storage = (e: StorageEvent) => {if((e.key===HISTORY_KEY||e.key===null)&&e.newValue===null)clear();};
    window.addEventListener('scanit-clear-history',clear);
    window.addEventListener('storage',storage);
    return () => {
      window.removeEventListener('scanit-clear-history',clear);
      window.removeEventListener('storage',storage);
    };
  }, []);

  const stop = () => {
    if (!active.current) return;
    active.current = false;
    cleanup.current?.();
    cleanup.current = null;
    
    setMultiResult({...multi.current,gyro:[...multi.current.gyro]});
    setRunning(false);
    wakeLock.current?.stop();
    setCaptureInterrupted(interrupted.current);
    const result = analyzeMotion(readings.current);
    const spectralResult = analyzeMotionSpectrum(readings.current);
    const scgResult = measurementMode.current === 'sternum' ? analyzeScg(readings.current) : null;
    const info = {timestamp: new Date().toISOString(), note: note.slice(0,160)};
    setMeasurementInfo(info);
    if (result) {
      const validRef = reference.trim() && Number(reference)>=35 && Number(reference)<=220 ? Number(reference) : null;
      setHistory(previous => [...previous, {timestamp: info.timestamp, mode: measurementMode.current, rms: result.variationRms, scg: scgResult, referenceBpm: validRef, note: info.note, posture: postureRef.current, durationSeconds: result.durationSeconds, requestedDurationSeconds: CAPTURE_DURATION_SECONDS, interrupted: interrupted.current}].slice(-100));
      if (isCaptureComplete(result.durationSeconds, interrupted.current) && result.quality !== "poor") {
      setControls(previous => ({...previous, [measurementMode.current]: {motion: result, spectrum: spectralResult}}));
      setRepeats(previous => ({...previous, [measurementMode.current]: [...previous[measurementMode.current], {rms: result.variationRms, scg: scgResult}].slice(-5)}));
      }
    }
    setReport(result);
    setMeasurementPosture(postureRef.current);
    setCaptureSeconds(result?.durationSeconds ?? 0);
    setCaptured([...readings.current]);
    setSpectrum(spectralResult);
    setScg(scgResult);
    setCrossResult(crossAnalyze(readings.current,multi.current.gyro,scgResult));
    setMeasuredReference(reference.trim() && Number(reference)>=35 && Number(reference)<=220 ? Number(reference) : null);
    setStatus(interrupted.current
      ? 'Mätningen avbröts när sidan lämnades eller skärmen låstes. Gör en ny mätning med Safari synligt.'
      : result ? !isCaptureComplete(result.durationSeconds)
        ? `Ofullständig registrering: mindre än ${MIN_CAPTURE_SECONDS} sekunder sensordata. Gör om hela mätningen på ${CAPTURE_DURATION_SECONDS} sekunder.`
        : 'Mätning genomförd'
      : 'För få mätpunkter – prova igen');
  };
  stopRef.current = stop;

  const cancelPreparation = (wasInterrupted = false) => {
    if (!starting.current) return;
    startGeneration.current++;
    starting.current = false;
    cancelCountdown.current?.();
    wakeLock.current?.stop();
    setPreparing(false);
    setCountdown(null);
    setStatus(wasInterrupted
      ? 'Starten avbröts när sidan lämnades. Starta igen med Safari synligt.'
      : 'Starten avbruten. Redo för en ny mätning.');
  };
  interruptRef.current = () => {
    if (active.current) {
      interrupted.current = true;
      stopRef.current();
    } else cancelPreparation(true);
  };

  const waitCountdown = () => new Promise<void>(resolve => {
    const finish = () => {
      window.clearTimeout(timer);
      if (cancelCountdown.current === finish) cancelCountdown.current = null;
      resolve();
    };
    const timer = window.setTimeout(finish, 1000);
    cancelCountdown.current = finish;
  });

  const start = async () => {
    if (!mounted.current || active.current || starting.current) return;
    starting.current=true;
    const generation = ++startGeneration.current;
    const isCurrentStart = () => mounted.current && startGeneration.current === generation && starting.current;
    setPreparing(true);
    setStatus('Förbereder mätning…');
    interrupted.current = false;
    setCaptureInterrupted(false);
    setReport(null);
    setCaptured([]);
    setSpectrum(null);
    setScg(null);setCrossResult(null);
    setCopyStatus('');
    setMeasurementInfo(null);
    setManualCopy(null);
    setElapsed(0);
    setSensorSource('DeviceMotion');
    readings.current = [];
    multi.current=emptyMulti();setMultiResult(null);
    measurementMode.current = mode;
    postureRef.current = posture;
    try {
      if (!('DeviceMotionEvent' in window) && !('Accelerometer' in window)) throw new Error('Rörelsesensor saknas i den här webbläsaren.');
      const motion = ('DeviceMotionEvent' in window ? DeviceMotionEvent : null) as PermissionMotionEvent | null;
      // Start both browser requests in the original button gesture. Awaiting the
      // motion prompt first can lose the activation needed by Safari's wake API.
      const wakeRequest = wakeLock.current?.start();
      if (motion && typeof motion.requestPermission === 'function') {
        const permission = await motion.requestPermission();
        if (!isCurrentStart()) return;
        if (permission !== 'granted') throw new Error('Rörelsebehörighet nekades. Tillåt åtkomst i Safari.');
      }
      await wakeRequest;
      if (!isCurrentStart()) return;
      if (document.visibilityState !== 'visible') throw new Error('Öppna Safari på skärmen och starta mätningen igen.');
      setCountdown(2);
      setStatus('Mätningen startar om 2 sekunder. Lägg telefonen stilla.');
      await waitCountdown();
      if (!isCurrentStart()) return;
      setCountdown(1);
      await waitCountdown();
      if (!isCurrentStart()) return;
      if (document.visibilityState !== 'visible') {
        cancelPreparation(true);
        return;
      }
      setCountdown(null);
      const startTime = performance.now();
      multi.current.origin=startTime;
      active.current = true;
      starting.current=false;
      setPreparing(false);
      const listener = (event: DeviceMotionEvent) => {
        if(!active.current)return;
        const t=performance.now(),g=event.rotationRate;
        if(g&&g.alpha!=null&&g.beta!=null&&g.gamma!=null&&[g.alpha,g.beta,g.gamma].every(Number.isFinite))multi.current.gyro.push({t,x:g.beta,y:g.gamma,z:g.alpha});
        if(usingFast)return;
        const a = event.accelerationIncludingGravity;
        if (!a || a.x == null || a.y == null || a.z == null) return;
        if (![a.x, a.y, a.z].every(Number.isFinite)) return;
        readings.current.push({ t: performance.now(), x: a.x, y: a.y, z: a.z });
      };
      // Generic Sensor API supports an explicit frequency request where implemented.
      // Safari normally exposes only DeviceMotion; do not synthesize extra samples.
      type FastAccelerometer = {x:number|null;y:number|null;z:number|null;start:()=>void;stop:()=>void;addEventListener:(name:string,cb:()=>void)=>void};
      const sensorWindow = window as Window & {Accelerometer?:new (options:{frequency:number})=>FastAccelerometer};
      let fastSensor:FastAccelerometer|null=null;
      let usingFast=false;
      if(sensorWindow.Accelerometer) {
        try {
          fastSensor=new sensorWindow.Accelerometer({frequency:REQUESTED_SENSOR_HZ});
          const sensor=fastSensor;
          sensor.addEventListener('reading',()=>{
            if(!active.current)return;
            const {x,y,z}=sensor;
            if(x==null||y==null||z==null||![x,y,z].every(Number.isFinite))return;
            readings.current.push({t:performance.now(),x,y,z});
          });
          sensor.start();
          usingFast=true;
          setSensorSource('Accelerometer API (begärt 200 Hz; faktisk frekvens visas i resultatet)');
        } catch {
          fastSensor=null;
        }
      }
      if(motion)window.addEventListener('devicemotion',listener);
      if(!usingFast) {
        if(!motion)throw new Error('Ingen tillgänglig rörelsesensor kunde startas.');
        setSensorSource('DeviceMotion (webbläsarens maximala leveransfrekvens)');
      }
      const interval = window.setInterval(() => setElapsed(Math.min(CAPTURE_DURATION_SECONDS, Math.floor((performance.now() - startTime) / 1000))), 250);
      const timeout = window.setTimeout(() => stopRef.current(), CAPTURE_DURATION_MS);
      cleanup.current = () => {
        window.removeEventListener('devicemotion', listener);
        try{fastSensor?.stop();}catch{}
        window.clearInterval(interval);
        window.clearTimeout(timeout);
      };
      setRunning(true);
      setStatus('Samlar verkliga rörelsedata…');
    } catch (e) {
      if (!mounted.current || startGeneration.current !== generation) return;
      active.current=false;cleanup.current?.();
      cleanup.current=null;
      starting.current=false;
      cancelCountdown.current?.();
      setPreparing(false);
      setRunning(false);
      setCountdown(null);
      wakeLock.current?.stop();
      setStatus(e instanceof Error ? e.message : 'Kunde inte läsa rörelsesensorn');
    }
  };

  const buildExportPayload = (includeSamples = false) => {
    if (!report || captured.length === 0 || !measurementInfo) return null;
    return {
      source: 'ScanIt iPhone browser accelerometer', timestamp: measurementInfo.timestamp,
      note: measurementInfo.note,
      measurement: 'accelerationIncludingGravity', units: 'm/s²',
      caution: 'Not an ECG, heart rate, or validated clinical measurement. Do not infer diagnoses.',
      summary: report,
      sensorSource,
      requestedSensorHz: sensorSource.startsWith('Accelerometer API') ? REQUESTED_SENSOR_HZ : null,
      exploratorySpectrum: spectrum,
      protocol: {mode: measurementMode.current, position: measurementMode.current === 'sternum' ? (measurementPosture === 'reclined45' ? 'Reclined approximately 45 degrees, iPhone on sternum' : 'Supine, iPhone on sternum') : 'Phone resting on a stable table', referenceBpm: measuredReference, requestedDurationSeconds: CAPTURE_DURATION_SECONDS, capturedDurationSeconds: captureSeconds, interrupted: captureInterrupted, completeCapture: isCaptureComplete(captureSeconds, captureInterrupted)},
      exploratoryScg: scg,
      multimodal: multiResult ? {
        clock:'performance.now relative to common session origin; delivery timestamps, not hardware synchronization',
        sessionOriginMs: multiResult.origin,
        scgClock:'Current exploratoryScg eventTimesMs, eventIntervals and dataGaps use absolute performance.now delivery timestamps; subtract sessionOriginMs for current session elapsed time only. Historical reports retain their own original clocks.',
        crossAnalysis:crossResult,
        accelerationStartMs:captured[0]!.t-multiResult.origin,
        gcg:{units:'degrees/s',columns:['elapsed_ms','beta','gamma','alpha'],sampleCount:multiResult.gyro.length,...(includeSamples ? {samples:multiResult.gyro.map(p=>[p.t-multiResult.origin,p.x,p.y,p.z])} : {}),analysis:summarizeChannel(multiResult.gyro,.7,3)},
        resp:{acceleration:summarizeChannel(captured,.1,.5),rotation:summarizeChannel(multiResult.gyro,.1,.5),warning:'Candidate low-frequency motion, not validated respiration'}
      }:null,
      harmonicChecks: scg?.harmonicChecks ?? null,
      pairedControl: controls,
      repeatedMeasurements: repeats,
      personalHistory: history,
      repeatability: summarizeRepeats(repeats[measurementMode.current]),
      ...(includeSamples ? {samples: captured.map(p => [Math.round(p.t - captured[0]!.t), Number(p.x.toFixed(5)), Number(p.y.toFixed(5)), Number(p.z.toFixed(5))])} : {}),
      columns: ['elapsed_ms','ax','ay','az'],
      analysis_request: 'Beskriv mätkvalitet, rörelseartefakter och återkommande mönster i SCG, GCG och RESP. Jämför tidsserier med gemensam sessionsreferens; ange osäker synkronisering. Ange tydligt vad som INTE kan utläsas ur dessa accelerometerdata. Hitta inte på puls, EKG eller diagnos.'
    };
  };

  const copyForAI = async () => {
    const payload = buildExportPayload();
    if (!payload) return;
    const text = serializeCompactMeasurement(payload);
    setManualCopy(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus(`Kort resultat kopierat (${text.length.toLocaleString('sv-SE')} tecken). Klistra in i AI-chatten.`);
    } catch {
      setManualCopy(text);
      setCopyStatus('Automatisk kopiering gick inte. Markera och kopiera det korta resultatet nedan.');
    }
  };

  const downloadFullResult = () => {
    const payload = buildExportPayload(true);
    if (!payload) return;
    let url: string | null = null;
    const link = document.createElement('a');
    try {
      const json = JSON.stringify({...payload, exportType: 'full_measurement', exportedAt: new Date().toISOString()});
      const blob = new Blob([json], {type: 'application/json;charset=utf-8'});
      url = URL.createObjectURL(blob);
      link.href = url;
      link.download = `scanit-${payload.timestamp.replace(/[:.]/g, '-')}.json`;
      document.body.appendChild(link);
      link.click();
      setCopyStatus('JSON-filen är redo att sparas. Bifoga den i chatten för analys av hela tidsserien eller ett visst ögonblick.');
    } catch {
      setCopyStatus('Kunde inte skapa JSON-filen. Öppna ScanIt i Safari och försök igen.');
    } finally {
      link.remove();
      // Allow Safari to finish consuming the object URL before releasing it.
      if (url) { const downloadUrl = url; window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 60000); }
    }
  };

  return (
    <Screen title="ScanIt · Multimodal" subtitle="Riktig iPhone-mätning utan extern utrustning">
      <Card>
        <Text style={styles.heading}>SCG · GCG · RESP</Text>
        <Text style={styles.body}>Välj mätprotokoll. För jämförelse: mät först på bröstbenet, sedan med samma telefon på ett stabilt bord.</Text>
        <AppButton label={mode === 'sternum' ? 'Bröstben · ryggläge (valt)' : 'Välj bröstben · ryggläge'} secondary disabled={running || preparing} onPress={() => setMode('sternum')} />
        <AppButton label={mode === 'table' ? 'Bord · kontrollmätning (valt)' : 'Välj bord · kontrollmätning'} secondary disabled={running || preparing} onPress={() => setMode('table')} />
        <Text style={styles.heading}>Kroppsställning</Text>
        <AppButton label={posture === 'reclined45' ? 'Halvsittande cirka 45° (valt)' : 'Välj halvsittande cirka 45°'} secondary disabled={running || preparing} onPress={() => setPosture('reclined45')} />
        <AppButton label={posture === 'supine' ? 'Liggande på rygg (valt)' : 'Välj liggande på rygg'} secondary disabled={running || preparing} onPress={() => setPosture('supine')} />
        <Text style={styles.body}>Personligt protokoll: ligg på rygg i samma position, använd samma telefon och orientering, och låt den vila mot samma punkt på bröstbenet. Gör tre bröstmätningar i följd och en bordskontroll. Flytta inte telefonen under en mätning.</Text>
        <TextInput value={note} onChangeText={setNote} placeholder="Anteckning, t.ex. placering eller rörelse (valfritt)" style={styles.input} />
        <Text style={styles.body}>Om du har en separat pulsmätare, ange dess värde före start. Referensen sparas tillsammans med mätningen.</Text>
        <TextInput value={reference} onChangeText={setReference} keyboardType="numeric" placeholder="Referenspuls, slag/min (valfritt)" style={styles.input} />
        <Text style={styles.body}>Placera telefonen stilla mot bröstkorgen eller på ett stabilt underlag. Undvik att hålla den i handen. Mätningen pågår i {CAPTURE_DURATION_SECONDS} sekunder. Appen aktiverar vaken skärm vid start. Låt Safari vara synligt under hela mätningen.</Text>
        <Text style={styles.status}>{status}</Text>
        {countdown !== null ? <Text style={styles.timer}>Start om {countdown}…</Text> : null}
        {running ? <Text style={styles.timer}>{elapsed} / {CAPTURE_DURATION_SECONDS} sekunder</Text> : null}
        {wakeStatus !== 'inactive' ? <Text style={styles.caption} accessibilityLiveRegion="polite">{WAKE_MESSAGES[wakeStatus]}</Text> : null}
        {(running || preparing) && wakeStatus === 'unavailable' ? <AppButton label="Försök aktivera vaken skärm igen" secondary onPress={() => { void wakeLock.current?.refresh(); }} /> : null}
        {running ? <AppButton label="Avsluta mätning" secondary onPress={stop} /> : preparing ? <AppButton label="Avbryt förberedelsen" secondary onPress={() => cancelPreparation()} /> : <AppButton label="Starta verklig mätning" onPress={start} />}
      </Card>

      {report ? <Card>
        <Text style={styles.heading}>Resultat att dela</Text>
        <Text style={styles.resultTitle}>{report.qualityText}</Text>
        <Text style={styles.body}>{report.durationSeconds.toFixed(1)} sekunder · {report.count} prover · {report.samplingHz.toFixed(1)} Hz</Text>
        {!isCaptureComplete(captureSeconds, captureInterrupted) ? <Text style={styles.status}>{captureInterrupted ? 'Avbruten mätning. Sidan måste vara synlig hela tiden.' : `Ofullständig mätning. Gör en ny registrering på ${CAPTURE_DURATION_SECONDS} sekunder.`}</Text> : null}
        <Text style={styles.body}>Kopiera en kort sammanfattning av den senaste mätningen: signalkvalitet och analys av SCG, GCG och RESP.</Text>
        <AppButton label="Kopiera kort resultat" onPress={copyForAI} />
        <AppButton label="Spara fullständig JSON" secondary onPress={downloadFullResult} />
        <Text style={styles.caption}>JSON-filen innehåller alla registrerade sensorprover och sparad mäthistorik. Bifoga filen om du vill analysera ett visst ögonblick, till exempel vid 16 sekunder. Ingen data skickas automatiskt.</Text>
        {copyStatus ? <Text style={styles.status} accessibilityLiveRegion="polite">{copyStatus}</Text> : null}
        {manualCopy ? <>
          <Text style={styles.body}>Tryck i fältet och välj Markera allt → Kopiera.</Text>
          <TextInput value={manualCopy} multiline selectTextOnFocus showSoftInputOnFocus={false} onChangeText={() => {}} accessibilityLabel="Kort resultat att kopiera manuellt" style={[styles.input, styles.copyField]} />
        </> : null}
      </Card> : null}

      <Card>
        <Text style={styles.heading}>Min personliga mäthistorik</Text>
        <Text style={styles.body}>{history.length} sparade mätningar på den här enheten (max 100). Ingen automatisk uppladdning.</Text>
        {history.slice(-8).reverse().map((item,i) => <Text key={item.timestamp+i} style={styles.body}>{new Date(item.timestamp).toLocaleString('sv-SE')} · {item.mode === 'sternum' ? 'Bröstben' : 'Bord'} · {item.mode === 'sternum' ? (item.posture === 'reclined45' ? '45°' : item.posture === 'supine' ? 'Ryggläge' : 'Okänd ställning') : 'Kontroll'} · {item.durationSeconds === undefined ? 'Okänd längd' : item.durationSeconds.toFixed(1)+' s'} · RMS {item.rms.toFixed(4)} m/s² · {item.scg?.quality === 'candidate' ? 'Mekaniskt mönster' : 'Ej verifierat mönster'}{item.note ? ' · '+item.note : ''}</Text>)}
        <Text style={styles.caption}>Historiken ligger lokalt i webbläsaren och kan försvinna om webbplatsens data rensas. Exportera JSON efter viktiga mätningar. Resultaten visar inte hjärthälsa.</Text>
        <AppButton label="Radera lokal mäthistorik" secondary onPress={() => setHistory([])} />
      </Card>
      <Card>
        <Text style={styles.heading}>Upprepbarhet · upp till fem fullständiga mätningar</Text>
        <Text style={styles.body}>Bröstben: {repeats.sternum.length}/5 mätningar · Bord: {repeats.table.length}/5 mätningar</Text>
        {(['sternum','table'] as const).map(key => { const summary = summarizeRepeats(repeats[key]); return <View key={key}>
          <Text style={styles.heading}>{key === 'sternum' ? 'Bröstben' : 'Bord'}</Text>
          {summary ? <>
            <Text style={styles.body}>Variation i RMS mellan mätningar: {summary.rmsRangePercent.toFixed(1)} % av medelvärdet.</Text>
            <Text style={styles.body}>Variation i kandidatintervall: {summary.medianIntervalRangePercent === null ? 'Otillräckligt underlag' : `${summary.medianIntervalRangePercent.toFixed(1)} %`}</Text>
            <Text style={styles.body}>Händelsejusterad mallkorrelation: {summary.templateSimilarity === null ? 'Otillräckligt underlag' : summary.templateSimilarity.toFixed(2)} ({summary.templatePairs} jämförbara mätpar)</Text>
            <Text style={styles.body}>Direkt kurvkorrelation: {summary.waveformSimilarity === null ? 'Ej beräkningsbar' : summary.waveformSimilarity.toFixed(2)} (tidsförskjutningskänslig).</Text>
            <Text style={styles.caption}>{summary.conclusion}</Text>
          </> : <Text style={styles.body}>Minst två mätningar behövs för jämförelse.</Text>}
        </View>; })}
        <AppButton label="Nollställ upprepade mätningar" secondary onPress={() => setRepeats({sternum: [], table: []})} />
      </Card>
      {controls.sternum && controls.table ? <Card>
        <Text style={styles.heading}>Bröstkorg kontra bord · kontrollanalys</Text>
        <Text style={styles.body}>Bröstkorg: {controls.sternum.motion.variationRms.toFixed(4)} m/s² RMS</Text>
        <Text style={styles.body}>Bord: {controls.table.motion.variationRms.toFixed(4)} m/s² RMS</Text>
        <Text style={styles.resultTitle}>{(controls.sternum.motion.variationRms / Math.max(0.000001, controls.table.motion.variationRms)).toFixed(1)}× rörelsevariation</Text>
        <Text style={styles.body}>Periodiskt band (0,7–3 Hz): {(() => { const a=controls.sternum?.spectrum?.bands.find(b=>b.fromHz===0.7); const b=controls.table?.spectrum?.bands.find(b=>b.fromHz===0.7); return a && b && b.strength>0 ? `${(a.strength/b.strength).toFixed(1)}× högre spektral styrka på bröstkorgen` : 'Ej jämförbart'; })()}</Text>
        <Text style={styles.caption}>Jämförelsen visar signal över bakgrundsnivå, inte att signalen kommer från hjärtat. Samma telefon, orientering och miljö bör användas. Referens-EKG eller PPG behövs för att verifiera hjärtkoppling.</Text>
        <AppButton label="Nollställ jämförelsen" secondary onPress={() => setControls({})} />
      </Card> : <Card muted><Text style={styles.heading}>Kontrollprotokoll</Text><Text style={styles.body}>Genomför en mätning på {CAPTURE_DURATION_SECONDS} sekunder på bröstbenet i ryggläge och en på ett stabilt bord. Appen jämför automatiskt resultaten när båda finns.</Text><Text style={styles.body}>Bröstkorg: {controls.sternum ? 'klar' : 'saknas'} · Bord: {controls.table ? 'klar' : 'saknas'}</Text></Card>}
      {multiResult ? <Card>
        <Text style={styles.heading}>Kompletterande sensorer</Text>
        <Text style={styles.body}>GCG: {multiResult.gyro.length} rotationsprover · {multiResult.gyro.length>=100?'registrerade':'otillräckliga eller saknas'}</Text>
        <Text style={styles.body}>RESP: {summarizeChannel(captured,.1,.5)?.axes.map(a=>a.axis+': '+(a.frequencyHz?.toFixed(2)??'–')+' Hz').join(' · ')??'Otillräckligt underlag'}</Text>
        <Text style={styles.caption}>Experimentella signaler. Ingen verifierad hjärt- eller andningsdiagnostik.</Text>
      </Card>:null}
      {crossResult ? <Card>
        <Text style={styles.heading}>Korsanalys · SCG / GCG / RESP</Text>
        <Text style={styles.body}>Gemensam datatäckning: {(crossResult.pairedCoverage*100).toFixed(1)} %</Text>
        <Text style={styles.body}>Mekanisk samstämmighet: {crossResult.mechanical?.validationCorrelation?.toFixed(2)??'Otillräckligt underlag'} · {crossResult.mechanical?.repeatable?'Återkommande korrelation':'Ej bekräftad mellan halvor'}</Text>
        <Text style={styles.body}>Långsam rörelse: {crossResult.respiratory?.validationCorrelation?.toFixed(2)??'Otillräckligt underlag'} · {crossResult.respiratory?.repeatable?'Återkommande korrelation':'Ej bekräftad mellan halvor'}</Text>
        <Text style={styles.caption}>Korrelation kan bero på gemensam rörelse. Inte verifierad fysiologisk aktivitet.</Text>
      </Card>:null}
      {report ? <>
        {scg ? <Card>
          <Text style={styles.heading}>SCG-analys · {measurementMode.current === 'sternum' ? 'Bröstben, ryggläge' : 'Bordskontroll'}</Text>
          <Text style={styles.body}>Kroppsställning: {measurementPosture === 'reclined45' ? 'Halvsittande cirka 45°' : 'Ryggläge'} · Sensorlängd: {captureSeconds.toFixed(2)} s</Text>
          {!isCaptureComplete(captureSeconds, captureInterrupted) ? <Text style={styles.status}>Mätningen är ofullständig. Upprepa för jämförbar personlig analys.</Text> : null}
          <Text style={styles.body}>Bedömning: {scg.quality === 'candidate' ? 'Mekaniskt mönster identifierat – ej verifierat' : scg.quality === 'insufficient' ? 'Störd mätning' : 'Inget säkert återkommande mönster'}</Text>
          <Text style={styles.body}>{scg.explanation}</Text>
          <Text style={styles.body}>Registrerade impulskandidater: {scg.candidateEvents} · Analysaxel: {scg.axis?.toUpperCase() ?? '–'}</Text>
          <Text style={styles.body}>Intervall som uppfyllde algoritmens kriterier: {scg.intervalCoveragePercent === null ? 'Ej beräkningsbart' : `${scg.intervalCoveragePercent.toFixed(1)} %`} · Bortvalda: {scg.rejectedIntervals} (korta: {scg.shortIntervals}, långa: {scg.longIntervals})</Text>
          <Text style={styles.body}>Signalformens samstämmighet inom mätningen: {scg.templateConsistency === null ? 'Kan inte bedömas' : scg.templateConsistency.toFixed(2)} (korrelation −1 till +1; ej medicinskt validerad)</Text>
          <Text style={styles.body}>Mekanisk mall: {scg.eventTemplate ? `${scg.templateEventCount} justerade impulskandidater` : 'Otillräckligt underlag'}</Text>
          <Text style={styles.body}>Filtrerad signal RMS: {scg.signalRms.toFixed(4)} m/s²</Text>
          <Text style={styles.body}>Tidsjitter (medianavvikelse): {scg.timingJitterMs.toFixed(2)} ms · {scg.resampled ? 'Interpolerad till jämna tidssteg' : 'Ej interpolerad'}</Text>
          {scg.artifactWarning ? <Text style={styles.caption}>{scg.artifactWarning}</Text> : null}
          <Text style={styles.body}>Stabilitet mellan mätningens halvor: {scg.windowConsistency ? 'Liknande antal impulser' : 'Ej bekräftad'}</Text>
          <Text style={styles.caption}>Detta är ingen pulsmätning eller hjärtdiagnostik. Impulser kan komma från andning, kontakt eller sensorbrus.</Text>
          <Text style={styles.heading}>Samtidig referenspuls (valfritt)</Text>
          <Text style={styles.body}>Ange uppmätt puls från separat mätare före start för att koppla den till just den mätningen. SCG räknar inte fram puls.</Text>
          <Text style={styles.body}>Referens registrerad vid mätningen: {measuredReference === null ? 'Saknas' : `${measuredReference} slag/min`}</Text>

        </Card> : null}
        {spectrum ? <Card>
          <Text style={styles.heading}>Frekvensanalys · experimentell</Text>
          {spectrum.bands.map(b => <Text key={b.name} style={styles.body}>{b.name} ({b.fromHz}–{b.toHz} Hz): starkaste komponent {b.peakHz === null ? 'ej identifierad' : `${b.peakHz.toFixed(2)} Hz`}</Text>)}
          <Text style={styles.body}>Stabilitet mellan två tidsfönster: {spectrum.windowsAgree ? 'Liknande dominerande frekvens' : 'Ej bekräftad'}</Text>
          <Text style={styles.caption}>{spectrum.warning}</Text>
        </Card> : null}
        <Card>
          <Text style={styles.eyebrow}>RESULTAT · SIGNALKVALITET</Text>
          <Text style={styles.resultTitle}>{report.qualityText}</Text>
          <Text style={styles.body}>{report.interpretation}</Text>
          <Text style={styles.heading}>Rörelser under mätningen</Text>
          <MotionWaveform samples={captured} />
          <Text style={styles.heading}>Översikt över rörelseintensitet</Text>
          <View style={styles.chart} accessibilityLabel={`Diagram över uppmätt rörelsevariation under ${report.durationSeconds.toFixed(1)} sekunder`}>
            {report.segments.map((value, index) => {
              const max = Math.max(0.05, ...report.segments);
              return <View key={index} style={[styles.bar, { height: Math.max(3, Math.min(88, (value / max) * 88)) }]} />;
            })}
          </View>
          <Text style={styles.caption}>Vänster = början, höger = slutet. Högre stapel betyder större rörelse, inte starkare hjärtslag.</Text>
        </Card>
        <Card>
          <Text style={styles.heading}>Vad vet vi?</Text>
          <Text style={styles.body}>Telefonen registrerade verkliga rörelser i {report.durationSeconds.toFixed(1)} sekunder. Vi har ännu inte identifierat någon fysiologisk signal med tillräcklig säkerhet för att visa puls eller andningsfrekvens.</Text>
          <Text style={styles.heading}>För bättre mätning</Text>
          <Text style={styles.body}>Använd samma placering varje gång, låt telefonen vila helt och undvik rörelse omkring den. Upprepa gärna mätningen och jämför kurvornas form.</Text>
        </Card>
        <Card muted>
          <Text style={styles.heading}>Tekniska detaljer</Text>
          <Text style={styles.body}>{report.count} prover · {report.samplingHz.toFixed(0)} prover/sekund · {report.gaps} dataluckor</Text>
          <Text style={styles.body}>Rörelsevariation: {report.variationRms.toFixed(4)} m/s²</Text>
          <Text style={styles.body}>Största rörelseavvikelse: {report.peakDeviation.toFixed(4)} m/s²</Text>
          <Text style={styles.caption}>Kvalitetsbedömningen bygger på experimentella gränser för rörelsestörningar och datatäckning, inte medicinska normalvärden.</Text>
        </Card>
      </> : null}
      <AppButton label="Simulerad bildrekonstruktion (separat demo)" secondary onPress={() => router.push('/imaging')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink, marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 21, color: colors.inkMuted },
  status: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  timer: { color: colors.ink, fontSize: 28, fontWeight: '800' },
  eyebrow: { color: colors.primary, fontSize: 11, letterSpacing: 1, fontWeight: '800' },
  resultTitle: { color: colors.ink, fontSize: 26, fontWeight: '800' },
  chart: { height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 2, paddingVertical: 8 },
  bar: { flex: 1, backgroundColor: colors.primary, borderRadius: 2 },
  input: { borderWidth: 1, borderColor: '#a4b5bb', borderRadius: 8, padding: 12, fontSize: 16, color: colors.ink },
  copyField: {height: 160, textAlignVertical: 'top'},
  caption: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
});

