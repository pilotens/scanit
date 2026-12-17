import { useState } from 'react';
import { useMediaCapture } from '@/hooks/useMediaCapture.web';
import { Text, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { analyzeBreathing, type BreathingReport, type BreathingPoint } from '@/services/sensors/breathingAnalysis';

export default function BreathingScreen(){
 const [status,setStatus]=useState('Redo att mäta');
 const [elapsed,setElapsed]=useState(0);
 const { begin, stop, running } = useMediaCapture(setStatus);
 const [report,setReport]=useState<BreathingReport|null>(null);
 const start=async()=>{
  const capture=begin(); if(!capture)return;
  setStatus("Begär mikrofonåtkomst…");
  setReport(null);setElapsed(0);
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Mikrofon kräver Safari via HTTPS.');
   const context=new AudioContext();
   capture.disposeWith(()=>{void context.close().catch(()=>{});});
   await context.resume();
   if(!capture.active())return;
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});
   if(!capture.attach(stream))return;
   if(context.state!=="running")await context.resume();
   if(!capture.active())return;
   if(context.state!=="running")throw Error("Ljudkontexten är inaktiv.");
   capture.started();
   const source=context.createMediaStreamSource(stream);
   const analyser=context.createAnalyser();analyser.fftSize=2048;
   source.connect(analyser);
   const samples=new Float32Array(analyser.fftSize);
   const points:BreathingPoint[]=[];
   const started=performance.now();
   context.onstatechange=()=>{if(capture.active()&&context.state!=="running")stop()};
   const tick=window.setInterval(()=>{
    if(!capture.active())return;
    analyser.getFloatTimeDomainData(samples);
    let sum=0;
    for(const sample of samples)sum+=sample*sample;
    points.push({t:performance.now(),amplitude:Math.sqrt(sum/samples.length)});
    setElapsed(Math.min(40,Math.floor((performance.now()-started)/1000)));
   },100);
   capture.disposeWith(()=>window.clearInterval(tick));
   const finish=()=>{
    if(!capture.finish())return;
    setReport(analyzeBreathing(points));
    setStatus('Mätning klar');
   };
   const timeout=window.setTimeout(finish,40000);
   capture.disposeWith(()=>window.clearTimeout(timeout));
   setStatus('Lyssnar efter återkommande andningsljud…');
  }catch(e){
   if(capture.finish())setStatus(e instanceof Error?e.message:'Mikrofonen kunde inte starta');
  }
 };
 return <Screen title="ScanIt · Andning" subtitle="Verklig ljudmätning med iPhone-mikrofon">
  <Card>
   <Text style={styles.heading}>Undersök din andningsrytm</Text>
   <Text style={styles.body}>Sitt stilla i ett tyst rum. Håll mikrofonen nära munnen eller näsan, utan att täcka den. Andas normalt i 40 sekunder. Prata inte under mätningen.</Text>
   <Text style={styles.body}>Ljud analyseras lokalt i webbläsaren och spelas inte in eller laddas upp.</Text>
   <Text style={styles.status}>{status}</Text>
   {running?<Text style={styles.value}>{elapsed} / 40 s</Text>:null}
   <AppButton label="Starta andningsmätning" onPress={start} disabled={running}/>
   <AppButton label="Stoppa" secondary onPress={stop} disabled={!running}/>
  </Card>
  {report?<Card>
   <Text style={styles.heading}>Andningsanalys</Text>
   <Text style={styles.value}>{report.breathsPerMinute===null?'Ingen tillförlitlig uppskattning':`${report.breathsPerMinute} andetag/min`}</Text>
   <Text style={styles.body}>{report.explanation}</Text>
   <View style={styles.chart}>
    {report.envelope.map((value,i)=>{const max=Math.max(.01,...report.envelope);return <View key={i} style={[styles.bar,{height:Math.max(3,Math.min(76,value/max*76))}]}/>;})}
   </View>
   <Text style={styles.body}>Ljudstyrka över tid. Högre staplar betyder starkare ljud, inte nödvändigtvis ett andetag.</Text>
   <Text style={styles.body}>Detta är ett experimentellt test och ersätter inte medicinsk bedömning.</Text>
  </Card>:null}
  <AppButton label="Mät puls med kameran" secondary onPress={()=>router.push('/pulse')}/>
 </Screen>;
}
const styles=StyleSheet.create({
 heading:{fontSize:17,fontWeight:'700',color:colors.ink},
 body:{fontSize:14,lineHeight:21,color:colors.inkMuted},
 status:{fontSize:15,fontWeight:'700',color:colors.primary},
 value:{fontSize:25,fontWeight:'800',color:colors.primary},
 chart:{height:90,flexDirection:'row',alignItems:'flex-end',gap:2},
 bar:{flex:1,backgroundColor:colors.primary,borderRadius:2},
});
