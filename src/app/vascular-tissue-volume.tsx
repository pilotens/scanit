import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume,type TissueVolumeTarget } from '@/vascular/tissue-volume';
import { fitTissueVolume,assessTissueVolume,commonLatticeDice,type TissueVolumeFit } from '@/vascular/tissue-volume-inverse';
const cases:{label:string;target:TissueVolumeTarget|null}[]=[
 {label:'A',target:{x:0,y:0,z:0,r:8,material:'blood'}},
 {label:'B',target:{x:-3,y:5,z:-5,r:7,material:'blood'}},
 {label:'C',target:null}
];
function color(v:number){const x=Math.max(0,Math.min(1,Math.abs(v)));return v<0?'rgb('+Math.round(15+55*x)+','+Math.round(25+130*x)+','+Math.round(45+205*x)+')':'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function TissueVolumeScreen(){
 const [selected,setSelected]=useState(0),[spacing,setSpacing]=useState<4|8>(8),[noise,setNoise]=useState(0),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false);
 const [mode,setMode]=useState<'magnitude'|'de'|'ds'>('magnitude');
 const [result,setResult]=useState<{fit:TissueVolumeFit;target:TissueVolumeTarget|null;noise:number}|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){if(busy)return;const c=cases[selected];if(!c)return;setBusy(true);reset();setTimeout(()=>{try{const scan=tissueVolume({target:c.target,steps:800});const fit=fitTissueVolume(scan,{spacing,iterations:1,noise,seed:27});setResult({fit,target:c.target,noise});setSlice(fit.peak.z);}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);}
 const fit=result?.fit;
 const coords=fit?Array.from({length:32/fit.spacing+1},(_,i)=>-16+i*fit.spacing):[];
 const metrics=result?assessTissueVolume(result.fit,result.target):null;
 const common=result?commonLatticeDice(result.fit,result.target):null;
 return <Screen title="Heterogeneous 3D Lab" subtitle="ScanIt RF Research · två materialparametrar">
  <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><AppButton label="Öppna Polarization & Information Lab" secondary onPress={()=>router.push('/vascular-polarized')} /><Text style={styles.body}>Förenklad 3D-fantom med hud-, fett-, muskel- och lungregioner. Multipla Debye-poler. 45 komplexa observationer vid 0,6/0,8/1 GHz. En iterativ uppdatering; beräkningen är mycket tung och kan blockera gränssnittet. Kör helst på dator.</Text>
  <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} style={[styles.chip,selected===i&&styles.active]} onPress={()=>{setSelected(i);reset();}}><Text style={styles.body}>{c.label}</Text></Pressable>)}</View>
  <View style={styles.row}>{([8,4] as const).map(s=><Pressable disabled={busy} key={s} style={[styles.chip,spacing===s&&styles.active]} onPress={()=>{setSpacing(s);reset();}}><Text style={styles.body}>{s} mm raster</Text></Pressable>)}</View>
  <View style={styles.row}>{[0,.001,.003].map(n=><Pressable disabled={busy} key={n} style={[styles.chip,noise===n&&styles.active]} onPress={()=>{setNoise(n);reset();}}><Text style={styles.body}>Brus {(100*n).toFixed(1)} %</Text></Pressable>)}</View>
  <AppButton label={busy?'Beräknar…':'Kör 3D-vävnadsrekonstruktion'} onPress={run}/>
  {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
  {fit&&result&&<Card><Text style={styles.warn}>{fit.accepted?'Experimentell signalpassning – ej verifierad geometri':'Avstår: '+fit.reason}</Text>
   <Text style={styles.body}>{fit.cells.length} voxlar · {fit.cells.length*2} okända parametrar · syntetiskt brus {(100*result.noise).toFixed(1)} %. Finare raster betyder inte fysisk upplösning.</Text>
   {fit.history.map(h=><Text key={h.iteration} style={styles.body}>Iteration {h.iteration} · kvarvarande kvadratiskt träningsfel {(100*h.train).toFixed(1)} % · undanhållet {(100*h.holdout).toFixed(1)} %</Text>)}
   <View style={styles.row}>{(['magnitude','de','ds'] as const).map(m=><Pressable key={m} style={[styles.chip,m===mode&&styles.active]} onPress={()=>setMode(m)}><Text style={styles.body}>{m==='magnitude'?'Kombinerad':m==='de'?'Δε∞':'Δσ'}</Text></Pressable>)}</View>
   <View style={styles.row}>{coords.map(z=><Pressable key={z} style={[styles.chip,slice===z&&styles.active]} onPress={()=>setSlice(z)}><Text style={styles.body}>{z} mm</Text></Pressable>)}</View>
   <View style={styles.map}>{coords.map(y=><View key={y} style={styles.mapRow}>{fit.cells.filter(p=>p.z===slice&&p.y===y).map(p=><View key={p.x} style={[styles.pixel,{backgroundColor:color(mode==='de'?p.de/20:mode==='ds'?p.ds/.8:fit.peak.magnitude>0?p.magnitude/fit.peak.magnitude:0)},fit.accepted&&p.x===fit.peak.x&&p.y===fit.peak.y&&p.z===fit.peak.z&&styles.peak]}/>)}</View>)}</View>
   <Text style={styles.body}>Modellkoefficienter, inte organ. Rått maximum ({fit.peak.x}, {fit.peak.y}, {fit.peak.z}) mm.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit och geometri'} secondary onPress={()=>setReveal(v=>!v)}/>
   {reveal&&<Text style={styles.body}>{result.target?'Positionsfel '+metrics?.error?.toFixed(2)+' mm · Dice på valt raster '+(metrics?.dice==null?'—':(100*metrics.dice).toFixed(1)+' %')+' · gemensamt 4 mm-raster '+(common===null?'—':(100*common).toFixed(1)+' %')+' · '+(fit.accepted&&metrics?.error!=null&&metrics.error<=4&&common!==null&&common>=.8?'geometrimål passerat':'geometrimål UNDERKÄNT'):'Ingen inklusion i facit · '+(fit.accepted?'falsk passning':'avstod')}</Text>}
  </Card>}
  <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Känd syntetisk bakgrund. Framåtraster 4 mm, förenklade gränser och punktkällor. Endast ändringar av epsilon-infinity och statisk konduktivitet skattas; inte relaxationer eller vävnadsidentitet. Brusnivån är känd i simuleringen. Ingen oberoende numerisk eller fysisk validering. Inte medicinsk användning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'},map:{backgroundColor:'#101d30',padding:4},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},peak:{borderColor:'#fff',borderWidth:2}});
