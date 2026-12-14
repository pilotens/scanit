import { useState,useRef } from 'react';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume,type TissueVolumeSweep,type TissueVolumePatch } from '@/vascular/tissue-volume';
import { fitConnected,connectedFixture,connectedMetrics,maskTopology,type ConnectedFit } from '@/vascular/connected-volume';
const cases=['elongated','branch','double','null'] as const;
const labels={elongated:'Avlång',branch:'Förgrenad',double:'Två separata',null:'Tom'};
const coords=Array.from({length:9},(_,i)=>-16+4*i);
export default function ConnectedScreen(){
 const ref=useRef<TissueVolumeSweep|null>(null);
 const [selected,setSelected]=useState<typeof cases[number]>('elongated'),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{fit:ConnectedFit;truth:TissueVolumePatch[]}|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){if(busy)return;setBusy(true);reset();setTimeout(()=>{try{const opts={steps:800,array:'polarized' as const,spacing:4 as const};const r=ref.current??tissueVolume({...opts,collect:true});ref.current=r;const truth=connectedFixture(r.grid,selected);const scan=truth.length?tissueVolume({...opts,contrast:truth}):r;setResult({fit:fitConnected(r,scan),truth});setSlice(0);}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);}
 const metrics=result?connectedMetrics(result.fit,result.truth):null;
 const topology=result?maskTopology(result.fit.cells):null;
 const truthTopo=result?maskTopology(result.truth):null;
 function map(cells:TissueVolumePatch[]){const keys=new Set(cells.map(p=>[p.x,p.y,p.z].join(',')));return <View style={styles.map}>{coords.map(y=><View key={y} style={styles.mapRow}>{coords.map(x=><View key={x} style={[styles.pixel,{backgroundColor:keys.has([x,y,slice].join(','))?'#dbbd72':'#101d30'}]}/>)}</View>)}</View>;}
 return <Screen title="Connected Shape Lab" subtitle="ScanIt RF Research · syntetiska 3D-masker">
 <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><Text style={styles.body}>Modellen söker en sammanhängande voxelmask med två gemensamma materialkoefficienter. Ingen sfärmall, men ett starkt antagande om sammanhängande och enhetlig kontrast. Tung simulering; kör helst på dator.</Text>
 <View style={styles.row}>{cases.map(c=><Pressable disabled={busy} key={c} style={[styles.chip,selected===c&&styles.active]} onPress={()=>{setSelected(c);reset();}}><Text style={styles.body}>{labels[c]}</Text></Pressable>)}</View>
 <AppButton label={busy?'Beräknar…':'Rekonstruera syntetisk mask'} onPress={run}/>
 {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
 {result&&topology&&<Card><Text style={styles.warn}>{result.fit.accepted?'Experimentell signalpassning – ej verifierad form':'Avstår: '+result.fit.reason}</Text><Text style={styles.body}>Undanhållna antennpar: {(100*result.fit.holdoutFit).toFixed(1)} % förklarad signalenergi. Mask: {topology.voxels} voxlar, {topology.components} komponenter.</Text>
 <View style={styles.row}>{coords.map(z=><Pressable key={z} style={[styles.chip,slice===z&&styles.active]} onPress={()=>setSlice(z)}><Text style={styles.body}>{z} mm</Text></Pressable>)}</View>
 <Text style={styles.heading}>Rekonstruktion, z={slice} mm</Text>{map(result.fit.cells)}
 <AppButton label={reveal?'Dölj facit':'Visa facit och geometri'} secondary onPress={()=>setReveal(v=>!v)}/>
 {reveal&&truthTopo&&<><Text style={styles.heading}>Syntetiskt facit</Text>{map(result.truth)}
 <Text style={styles.body}>Facit: {truthTopo.voxels} voxlar, {truthTopo.components} komponenter. Dice {metrics?.dice==null?'—':(100*metrics.dice).toFixed(1)+' %'} · tyngdpunktsfel {metrics?.centroidError==null?'—':metrics.centroidError.toFixed(2)+' mm'}.</Text>
 <Text style={styles.warn}>{result.truth.length?(result.fit.accepted&&metrics?.dice!=null&&metrics.dice>=.8&&metrics.centroidError!=null&&metrics.centroidError<=4&&truthTopo.components===topology.components?'Utvecklingstestets maskkrav passerat':'Maskkrav UNDERKÄNT'):(result.fit.accepted?'Falsk detektion':'Tommodell avvisad')}</Text></>}
 </Card>}
 <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Samma förenklade simulator, inga fysiska mätningar. Algoritmen kan inte representera flera separata objekt och kan skapa falska förbindelser. 4 mm raster är inte fysisk upplösning. Tyngdpunktsfel är inte samma mått som tidigare maximumfel. Ingen medicinsk användning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'},map:{backgroundColor:'#101d30',padding:4},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1,borderWidth:.5,borderColor:'#385064'}});
