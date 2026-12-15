import { useState } from 'react';
import { View,Text,StyleSheet,Platform,Linking } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { decodeWav,analyzeCarrier,type CarrierResult } from '@/acoustic/carrier';
const upstream='https://github.com/Phonotonos/Phonotonos/blob/main/DataExample/sample.wav';
export default function AcousticReplayScreen(){
 const [result,setResult]=useState<CarrierResult|null>(null),[name,setName]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mic,setMic]=useState('');
 function pick(){
  if(Platform.OS!=='web'||busy)return;
  const input=document.createElement('input');input.type='file';input.accept='.wav,audio/wav,audio/x-wav';input.style.display='none';document.body.appendChild(input);
  input.addEventListener('cancel',()=>input.remove(),{once:true});
  input.addEventListener('change',async()=>{const file=input.files?.[0];input.remove();if(!file)return;setBusy(true);setError('');setResult(null);setName(file.name);
   try{if(file.size>32*1024*1024)throw Error('Max 32 MiB');const wav=decodeWav(new Uint8Array(await file.arrayBuffer()));setResult(analyzeCarrier(wav.samples,wav.sampleRate));}
   catch(e){setError(e instanceof Error?e.message:'Importfel');}finally{setBusy(false);}
  },{once:true});input.click();
 }
 async function microphone(){
  if(Platform.OS!=='web')return;
  setMic('Kontrollerar mikrofonbehörighet…');
  let stream:MediaStream|null=null;let ctx:AudioContext|null=null;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Mikrofon-API saknas i denna webbläsarkontext');
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   const settings=stream.getAudioTracks()[0]?.getSettings();
   if(typeof AudioContext!=='undefined')ctx=new AudioContext();
   setMic('Mikrofon tillgänglig. Rapporterad samplingsfrekvens: '+(settings?.sampleRate??'okänd')+' Hz. AudioContext: '+(ctx?.sampleRate??'okänd')+' Hz. Ingen ton sändes och inget ljud sparades. Detta verifierar inte 21 kHz-bandbredd.');
  }catch(e){setMic(e instanceof Error?e.message:'Mikrofonkontroll misslyckades');}
  finally{stream?.getTracks().forEach(t=>t.stop());if(ctx)await ctx.close().catch(()=>{});}
 }
 function save(){if(!result||Platform.OS!=='web')return;const url=URL.createObjectURL(new Blob([JSON.stringify({file:name,...result},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='scanit-acoustic-carrier.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
 const bars=result?Array.from({length:96},(_,i)=>{const a=Math.floor(i*result.frames.length/96),b=Math.max(a+1,Math.floor((i+1)*result.frames.length/96));const rows=result.frames.slice(a,b);return Math.max(0,...rows.map(p=>Math.abs(p.delta)));}):[];
 const max=Math.max(.001,...bars);
 return <Screen title="ScanIt Phone-Only" subtitle="Acoustic Replay · forskningsprototyp">
 <Card><Text style={styles.warn}>SIGNALANALYS – INTE BLODFLÖDESMÄTNING</Text><Text style={styles.body}>Läs en lokal mono PCM16 WAV-fil, 44–96 kHz. Den oberoende analysmotorn extraherar en 21 kHz-bärvåg med komplex demodulation. Ingen medicinsk tolkning, ingen RF-sändning, ingen aktiv akustisk kroppsmätning.</Text>
 <AppButton label="Öppna Phonotonos originalinspelning" secondary onPress={()=>{void Linking.openURL(upstream).catch(()=>setError('Kunde inte öppna källan'));}}/>
 {Platform.OS==='web'?<><AppButton label={busy?'Analyserar…':'Importera WAV och analysera'} onPress={pick}/><AppButton label="Kontrollera mikrofon (ingen inspelning)" secondary onPress={()=>{void microphone();}}/></>:<Text style={styles.body}>WAV-filimport och mikrofonkontroll är tillgängliga i webbversionen. Native iOS-insamling är inte implementerad.</Text>}
 {Platform.OS==='web'&&<AppButton label="Aktiv akustisk signaltest (endast föremål)" secondary onPress={()=>{const base=new URL(window.location.href);if(base.pathname.endsWith('/'))base.pathname=base.pathname.slice(0,-1);base.search='';base.hash='';window.location.assign(new URL('acoustic-bench.html',base).href);}}/>}
 {!!mic&&<Text style={styles.body}>{mic}</Text>}{!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
 {result&&<Card><Text style={styles.heading}>{name}</Text><Text style={styles.warn}>{result.status==='carrier-observed'?'Bärvåg observerad – ingen fysiologisk slutsats':result.status==='clipping'?'Klippning – analys begränsad':'Bärvåg inte etablerad'}</Text>
 <Text style={styles.body}>{result.duration.toFixed(2)} s · {result.sampleRate} Hz · {result.frameRate.toFixed(3)} analysvärden/s.</Text>
 <Text style={styles.body}>Medianamplitud {result.medianAmplitude.toFixed(5)} (relativ fullskala) · klippning {(100*result.clippedFraction).toFixed(2)} %.</Text>
 <Text style={styles.heading}>Absoluta fasförändringar, max per tidsintervall</Text><View style={styles.chart}>{bars.map((v,i)=><View key={i} style={{flex:1,height:Math.max(1,100*v/max),backgroundColor:'#53b5b4'}}/>)}</View>
 <Text style={styles.body}>0–{result.duration.toFixed(1)} s. Max fassteg {max.toFixed(4)} rad. Rörelse, drift och andra störningar kan orsaka fasändringar.</Text>
 <AppButton label="Exportera signalanalys (JSON)" onPress={save}/></Card>}
 <Card><Text style={styles.heading}>RF-spår</Text><Text style={styles.body}>Webbläsaren exponerar inte koherenta Wi-Fi/UWB-ekon. Publika radio-API:er måste verifieras separat i native iOS. Ingen rå RF-data visas här.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},chart:{height:110,flexDirection:'row',alignItems:'flex-end',backgroundColor:'#101d30',padding:5,gap:1}});
