import { useState } from 'react';
import { useMediaCapture } from '@/hooks/useMediaCapture.web';
import { Text, StyleSheet, TextInput } from 'react-native';
import { router } from 'expo-router';
import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { colors } from '@/constants/theme';
import { estimateOpticalPulse, type PulseResult } from '@/services/sensors/opticalPulse';

export default function OpticalPulseScreen() {
  const [status,setStatus]=useState('Redo');
  const [seconds,setSeconds]=useState(0);
  const [result,setResult]=useState<PulseResult|null>(null);
  const [reference,setReference]=useState('');
  const [copyStatus,setCopyStatus]=useState('');
  const { begin, stop, running } = useMediaCapture(setStatus);
  const copyReport=async()=>{
    if(!result)return;
    const referenceBpm=Number(reference);
    const validReference=reference.trim()!=='' && Number.isFinite(referenceBpm) && referenceBpm>=35 && referenceBpm<=220;
    const data={source:'ScanIt experimental camera PPG',date:new Date().toISOString(),result,
      referenceBpm:validReference?referenceBpm:null,
      absoluteErrorBpm:validReference && result.bpm!==null?Math.abs(referenceBpm-result.bpm):null,
      note:'Experimental and not clinically validated. No ECG or diagnostic interpretation.'};
    try{await navigator.clipboard.writeText(JSON.stringify(data));setCopyStatus('Rapport kopierad.');}
    catch{setCopyStatus('Safari tillät inte kopiering.');}
  };
  const start=async()=>{
    const capture=begin(); if(!capture)return;
    setSeconds(0);setCopyStatus("");setReference("");
    setResult(null);
    setStatus('Begär kameraåtkomst…');
    try {
      if(!navigator.mediaDevices?.getUserMedia)throw new Error('Kameraåtkomst kräver Safari och HTTPS.');
      const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:320},height:{ideal:240},frameRate:{ideal:20}}});
      if(!capture.attach(stream))return;
      const video=document.createElement('video');
      video.setAttribute('playsinline','true');
      video.muted=true;video.srcObject=stream;
      capture.disposeWith(()=>{video.pause();video.srcObject=null;});
      await video.play();
      if(!capture.active())return;
      capture.started();
      const canvas=document.createElement('canvas');canvas.width=24;canvas.height=24;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw new Error('Bildanalys stöds inte av webbläsaren.');
      const points:{t:number;value:number}[]=[];
      const started=performance.now();
      const tick=window.setInterval(()=>{
        if(!capture.active()||video.readyState<2)return;
        ctx.drawImage(video,0,0,24,24);
        const data=ctx.getImageData(0,0,24,24).data;
        let sum=0;
        for(let i=0;i<data.length;i+=4)sum+=data[i]!;
        points.push({t:performance.now(),value:sum/(data.length/4)});
        setSeconds(Math.min(30,Math.floor((performance.now()-started)/1000)));
      },50);
      capture.disposeWith(()=>window.clearInterval(tick));
      const finish=()=>{
        if(!capture.finish())return;
        const analysis=estimateOpticalPulse(points);
        setResult(analysis);
        setStatus('Mätningen avslutad');
      };
      const timeout=window.setTimeout(finish,30000);
      capture.disposeWith(()=>window.clearTimeout(timeout));
      setStatus('Mäter ljusvariationer i 30 sekunder. Håll stilla.');
    } catch(error) {
      if(capture.finish())setStatus(error instanceof Error?error.message:'Kameran kunde inte startas');
    }
  };
  return <Screen title="ScanIt · Optisk puls" subtitle="Experimentell pulsmätning med iPhone-kamera">
    <Card>
      <Text style={styles.heading}>Mät puls med kameran</Text>
      <Text style={styles.body}>Placera fingertoppen varsamt över den bakre kameran utan att trycka hårt. Se till att det finns tillräckligt med ljus. Håll fingret helt stilla i 30 sekunder. Safari kan inte garantera att kamerablixten kan aktiveras.</Text>
      <Text style={styles.body}>Mätningen sker lokalt i webbläsaren. Kamerabilder sparas eller laddas inte upp.</Text>
      <Text style={styles.status}>{status}</Text>
      {running?<Text style={styles.heading}>{seconds} / 30 sekunder</Text>:null}
      <AppButton label="Starta kameramätning" onPress={start} disabled={running}/>
      <AppButton label="Avbryt mätning" secondary onPress={stop} disabled={!running}/>
    </Card>
    {result?<Card>
      <Text style={styles.heading}>Din optiska pulssignal</Text>
      <Text style={styles.value}>{result.bpm===null?'Ingen säker uppskattning':`${result.bpm} slag/min`}</Text>
      <Text style={styles.body}>{result.explanation}</Text>
      <Text style={styles.body}>Insamling: {result.durationSeconds.toFixed(1)} sekunder, {result.sampleCount} kameramätningar.</Text>
      <Text style={styles.body}>Detta är ett experimentellt test, inte en medicinsk mätning eller ett EKG.</Text>
      {result.signalScore!==undefined?<Text style={styles.body}>Signalens spektrala styrka: {result.signalScore.toFixed(2)} · variation mellan två tidsfönster: {result.stabilityBpm} slag/min.</Text>:null}
      <Text style={styles.heading}>Jämför med referensmätare</Text>
      <Text style={styles.body}>Ange samtidig puls från en riktig pulsmätare. Detta sparas inte automatiskt.</Text>
      <TextInput value={reference} onChangeText={setReference} keyboardType="numeric" placeholder="Referenspuls i slag/min" style={styles.input}/>
      {reference.trim()!=='' && result.bpm!==null && Number(reference)>=35 && Number(reference)<=220?<Text style={styles.body}>Absolut skillnad: {Math.abs(Number(reference)-result.bpm)} slag/min.</Text>:null}
      <AppButton label="Kopiera pulsrapport till AI" onPress={copyReport}/>
      {copyStatus?<Text style={styles.status}>{copyStatus}</Text>:null}
    </Card>:null}
    <AppButton label="Mät rörelse med accelerometern" secondary onPress={()=>router.push('/phone-sensors')}/>
  </Screen>;
}
const styles=StyleSheet.create({
 heading:{fontSize:18,fontWeight:'700',color:colors.ink},
 body:{fontSize:14,lineHeight:21,color:colors.inkMuted},
 status:{fontSize:15,fontWeight:'700',color:colors.primary},
 value:{fontSize:27,fontWeight:'800',color:colors.primary},
 input:{borderWidth:1,borderColor:'#a4b5bb',borderRadius:8,padding:12,color:colors.ink,fontSize:16},
});
