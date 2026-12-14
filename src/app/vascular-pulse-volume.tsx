import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { pulseVolume } from '@/vascular/pulse-volume';
import { fitVolume,type PulseFit } from '@/vascular/pulse-volume-inverse';
import type { VolumeTarget } from '@/vascular/volume';
const cases:{label:string;target:VolumeTarget|null}[]=[
 {label:'A',target:{x:8,y:-8,z:8,r:8,delta:2}},
 {label:'B',target:{x:-5,y:7,z:-9,r:7,delta:2}},
 {label:'C',target:{x:0,y:0,z:16,r:4,delta:1}},
 {label:'D',target:null}
];
const slices=[-16,-8,0,8,16];
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function PulseVolumeScreen(){
 const [selected,setSelected]=useState(0),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{fit:PulseFit;target:VolumeTarget|null}|null>(null);
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  setTimeout(()=>{try{const scan=pulseVolume({target:c.target}),fit=fitVolume(scan,{iterations:2});setResult({fit,target:c.target});setSlice(fit.peak.z);}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 const t=result?.target,fit=result?.fit;
 const errorMm=t&&fit?Math.hypot(fit.peak.x-t.x,fit.peak.y-t.y,fit.peak.z-t.z):null;
 let tp=0,fp=0,fn=0;
 if(t&&fit)for(const p of fit.state){const q=Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z)<=t.r,m=fit.peak.de>1e-8&&p.de>=fit.peak.de*.5;if(q&&m)tp++;else if(m)fp++;else if(q)fn++;}
 const dice=t&&2*tp+fp+fn>0?2*tp/(2*tp+fp+fn):null;
 return <Screen title="Dispersive 3D Lab" subtitle="ScanIt RF Research · 3D puls och iterativ inversion">
  <Card><Text style={styles.warn}>FORSKNING – INGEN KROPPSAVBILDNING</Text><AppButton label="Öppna Heterogeneous 3D Lab" secondary onPress={()=>router.push('/vascular-tissue-volume')} /><Text style={styles.body}>Sex virtuella sändare/mottagare, 45 komplexa observationer vid 1, 1,5 och 2 GHz. 22³ simuleringsceller, 125 rekonstruktionsvoxlar. Homogen konstgjord enpolig Debye-fantom. Endast positiv permittivitetskontrast skattas. Mycket tung beräkning; kör helst på dator. Testfallen har inget tillsatt brus.</Text>
  <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);setResult(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.body}>{c.label}</Text></Pressable>)}</View>
  <AppButton label={busy?'Beräknar…':'Kör icke-linjär 3D-rekonstruktion'} onPress={run}/>
  {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
  {fit&&<Card><Text style={styles.warn}>{fit.accepted?'Experimentell signalpassning – ej geometrisk verifiering':'Avstår: '+fit.reason}</Text>
   {fit.history.map(h=><Text key={h.iteration} style={styles.body}>Iteration {h.iteration} · kvarvarande kvadratiskt träningsfel {(100*h.train).toFixed(2)} % · undanhållet {(100*h.holdout).toFixed(2)} %</Text>)}
   <Text style={styles.body}>Normaliserade modellkoefficienter, z-snitt i mm. Inte anatomiska bilder eller sannolikhet.</Text>
   <View style={styles.row}>{slices.map(z=><Pressable key={z} style={[styles.chip,slice===z&&styles.active]} onPress={()=>setSlice(z)}><Text style={styles.body}>{z}</Text></Pressable>)}</View>
   <View style={styles.map}>{slices.map(y=><View key={y} style={styles.mapRow}>{fit.state.filter(p=>p.z===slice&&p.y===y).map(p=><View key={p.x} style={[styles.pixel,{backgroundColor:color(fit.peak.de>0?p.de/fit.peak.de:0)},fit.accepted&&p.x===fit.peak.x&&p.y===fit.peak.y&&p.z===fit.peak.z&&styles.peak]}/>)}</View>)}</View>
   <Text style={styles.body}>Rått maximum ({fit.peak.x}, {fit.peak.y}, {fit.peak.z}) mm. Rastersteg 8 mm är inte fysisk upplösning.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit och acceptans'} secondary onPress={()=>setReveal(v=>!v)}/>
   {reveal&&<Text style={styles.body}>{t?'Positionsfel '+errorMm?.toFixed(2)+' mm · Dice '+(dice===null?'—':(100*dice).toFixed(1)+' %')+' · '+(fit.accepted&&errorMm!==null&&errorMm<=4&&dice!==null&&dice>=.8?'geometrimål passerat':'geometrimål UNDERKÄNT'):'Ingen inklusion i facit · '+(fit.accepted?'falsk passning':'avstod')}</Text>}
  </Card>}
  <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Samma förenklade solver genererar referens och testdata. Ingen mätdata, ingen vävnadsmodell i 3D, ingen oberoende numerisk eller fysisk validering. God signalpassning bevisar inte geometri.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'},map:{backgroundColor:'#101d30',padding:4},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},peak:{borderColor:'#fff',borderWidth:2}});
