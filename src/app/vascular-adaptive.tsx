import { useState,useRef } from 'react';
import { View,Text,Pressable,StyleSheet,Platform } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume,type TissueVolumeSweep,type TissueVolumePatch } from '@/vascular/tissue-volume';
import { verifyAdaptive } from '@/vascular/adaptive-verification';
import { adaptiveFixture,adaptiveDice,addSyntheticNoise } from '@/vascular/adaptive-fixtures';
const cases=['pair','irregular','null'] as const;
const labels={pair:'Två regioner',irregular:'Oregelbunden',null:'Tom'};
const sourceSets=[[0],[0,2,3],[0,2,3,4,5,6,7]];
const coords=Array.from({length:9},(_,i)=>-16+4*i);
export default function AdaptiveRegionScreen(){
 const reference=useRef<TissueVolumeSweep|null>(null);
 const [kind,setKind]=useState<typeof cases[number]>('pair'),[sourceIndex,setSourceIndex]=useState(2),[maxRegionCells,setMaxRegionCells]=useState(2),[noise,setNoise]=useState(0),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{fit:ReturnType<typeof verifyAdaptive>;truth:TissueVolumePatch[]}|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){if(busy||Platform.OS!=='web')return;const trainSources=sourceSets[sourceIndex];if(!trainSources)return;setBusy(true);reset();setTimeout(()=>{try{
 const opts={steps:800,array:'polarized' as const,spacing:4 as const},ref=reference.current??tissueVolume({...opts,collect:true});reference.current=ref;
 const truth=adaptiveFixture(kind),clean=truth.length?tissueVolume({...opts,contrast:truth}):ref,scan=noise?addSyntheticNoise(ref,clean,noise,27):clean;
 const fit=verifyAdaptive(ref,scan,{trainSources,maxRegionCells});setResult({fit,truth});setSlice(0);
 }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},40);}
 function map(cells:{x:number;y:number;z:number}[]){const keys=new Set(cells.map(p=>[p.x,p.y,p.z].join(',')));return <View style={styles.map}>{coords.map(y=><View key={y} style={styles.mapRow}>{coords.map(x=><View key={x} style={[styles.pixel,{backgroundColor:keys.has([x,y,slice].join(','))?'#dbbd72':'#101d30'}]}/>)}</View>)}</View>;}
 const d=result?.fit.decision,raw=result?.fit.discovery.regions.flatMap(r=>r.cells)??[];
 const dice=result?adaptiveDice(result.fit.discovery.regions,result.truth):null;
 return <Screen title="Adaptive Region Lab" subtitle="ScanIt RF Research · syntetisk 3D-rekonstruktion">
 <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><Text style={styles.body}>Gemensam materialpassning, flytt av kandidatregioner och valbara sammanhängande maskredigeringar. En sändarplats undanhålls helt, inklusive ömsesidiga antennpar. Ny full framåtsimulering kontrollerar modellen. Tung beräkning på dator.</Text>
 <View style={styles.row}>{cases.map(k=><Pressable disabled={busy} key={k} style={[styles.chip,k===kind&&styles.active]} onPress={()=>{setKind(k);reset();}}><Text style={styles.body}>{labels[k]}</Text></Pressable>)}</View>
 <View style={styles.row}>{sourceSets.map((s,i)=><Pressable disabled={busy} key={i} style={[styles.chip,i===sourceIndex&&styles.active]} onPress={()=>{setSourceIndex(i);reset();}}><Text style={styles.body}>{s.length} träningsportar</Text></Pressable>)}</View>
 <View style={styles.row}>{[2,6].map(s=><Pressable disabled={busy} key={s} style={[styles.chip,s===maxRegionCells&&styles.active]} onPress={()=>{setMaxRegionCells(s);reset();}}><Text style={styles.body}>Högst {s} voxlar/region</Text></Pressable>)}</View>
 <View style={styles.row}>{[0,.001,.003].map(n=><Pressable disabled={busy} key={n} style={[styles.chip,n===noise&&styles.active]} onPress={()=>{setNoise(n);reset();}}><Text style={styles.body}>Brus {(100*n).toFixed(1)} %</Text></Pressable>)}</View>
 {Platform.OS==='web'?<AppButton label={busy?'Beräknar…':'Kör adaptiv rekonstruktion'} onPress={run}/>:<Text style={styles.warn}>Körning är begränsad till webb/dator tills mobilprestanda har verifierats.</Text>}
 {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
 {result&&d&&<Card><Text style={styles.warn}>{d.status==='conditional-support'?'Villkorad signalpassning – inte verifierad geometri':'Avstår: '+d.status}</Text>
 <Text style={styles.body}>Träningsresidual {d.trainResidual==null?'—':(100*d.trainResidual).toFixed(2)+' %'} · valideringsresidual {d.validationResidual==null?'—':(100*d.validationResidual).toFixed(2)+' %'}. Antagen tolerans 12 %, ej kalibrerad.</Text>
 {result.fit.discovery.history.map((h,i)=><Text key={i} style={styles.body}>{h.action} · {h.count} regioner · linjär träningspassning {(100*h.trainFit).toFixed(2)} %</Text>)}
 <View style={styles.row}>{coords.map(z=><Pressable key={z} style={[styles.chip,z===slice&&styles.active]} onPress={()=>setSlice(z)}><Text style={styles.body}>{z} mm</Text></Pressable>)}</View>
 <Text style={styles.heading}>Rå modell, z={slice} mm (även vid avvisning)</Text>{map(raw)}
 <AppButton label={reveal?'Dölj facit':'Visa syntetiskt facit'} secondary onPress={()=>setReveal(v=>!v)}/>
 {reveal&&<><Text style={styles.heading}>Facit</Text>{map(result.truth)}<Text style={styles.body}>Dice {dice===null?'—':(100*dice).toFixed(1)+' %'} · {raw.length} modellvoxlar / {result.truth.length} facitvoxlar.</Text><Text style={styles.warn}>{result.truth.length?(dice!==null&&dice>=.8&&d.status==='conditional-support'?'Detta utvecklingstests formmål passerat':'Formmål UNDERKÄNT'):(raw.length===0?'Tommodell avvisad':'Falsk kandidat i tommodell')}</Text></>}
 </Card>}
 <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Modell med högst fyra små regioner och två enhetliga positiva kontrastvärden per region. Rå mask kan vara fel även vid god signalpassning. Rasterstorlek är inte fysisk upplösning. Syntetiskt brus relativt referenssignalens RMS. Inga verkliga instrumentdata.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'},map:{backgroundColor:'#101d30',padding:4},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1,borderWidth:.5,borderColor:'#385064'}});
