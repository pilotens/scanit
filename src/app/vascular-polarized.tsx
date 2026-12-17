import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume,type TissueVolumeSweep,type TissueVolumeTarget } from '@/vascular/tissue-volume';
import { fitPortSystem,type PortFit } from '@/vascular/polarized-volume';
import { fitTV } from '@/vascular/tv-volume';
import { fitCompact,compactDice,type CompactResult } from '@/vascular/compact-volume';
import { commonLatticeDice } from '@/vascular/tissue-volume-inverse';
import { useRef } from 'react';
const cases:{label:string;target:TissueVolumeTarget|null}[]=[
 {label:'A',target:{x:0,y:0,z:0,r:8,material:'blood'}},
 {label:'B',target:{x:-3,y:5,z:-5,r:7,material:'blood'}},
 {label:'C',target:null}
];
const coords=Array.from({length:9},(_,i)=>-16+4*i);
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function PolarizedVolumeScreen(){
 const reference=useRef<TissueVolumeSweep|null>(null);
 const [selected,setSelected]=useState(0),[sparsity,setSparsity]=useState(0),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{target:TissueVolumeTarget|null;runs:{label:string;fit:PortFit}[];compact:CompactResult}|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){if(busy)return;const c=cases[selected];if(!c)return;setBusy(true);reset();setTimeout(()=>{try{
 const opts={steps:800,array:'polarized' as const,spacing:4 as const};const ref=reference.current??tissueVolume({...opts,collect:true});reference.current=ref;const scan=c.target?tissueVolume({...opts,target:c.target}):ref;
 const runs=[{label:'6 z-polariserade portar',fit:fitPortSystem(ref,scan,{mode:'standard',sparsity})},{label:'8 portar, x/y/z',fit:fitPortSystem(ref,scan,{mode:'polarized',sparsity})}];runs.push({label:'8 portar · TV (0,01)',fit:fitTV(ref,scan,{tv:.01})});setResult({target:c.target,runs,compact:fitCompact(ref,scan)});setSlice(0);
 }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);}
 return <Screen title="Polarization & Information Lab" subtitle="ScanIt RF Research · syntetiska 3D-fantomer">
 <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><AppButton label="Öppna Connected Shape Lab" secondary onPress={()=>router.push('/vascular-connected')} /><Text style={styles.body}>Samma sex positioner med två extra ortogonala virtuella portar. Jämför samma syntetiska data, fast 4 mm raster, samma grupperade undanhållna antennpar och samma regulariseringsval. Inga verkliga antenner. Tung beräkning: kör helst på dator.</Text>
 <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} style={[styles.chip,selected===i&&styles.active]} onPress={()=>{setSelected(i);reset();}}><Text style={styles.body}>{c.label}</Text></Pressable>)}</View>
 <View style={styles.row}>{[0,.025,.075].map(v=><Pressable disabled={busy} key={v} style={[styles.chip,sparsity===v&&styles.active]} onPress={()=>{setSparsity(v);reset();}}><Text style={styles.body}>{v===0?'L2': 'Gruppgles '+v}</Text></Pressable>)}</View>
 <AppButton label={busy?'Beräknar…':'Jämför polarisationer'} onPress={run}/>
 {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
 {result&&<Card><View style={styles.row}>{coords.map(z=><Pressable key={z} style={[styles.chip,slice===z&&styles.active]} onPress={()=>setSlice(z)}><Text style={styles.body}>{z} mm</Text></Pressable>)}</View>
 {result.runs.map(({label,fit})=><View key={label}>
 <Text style={styles.heading}>{label}</Text><Text style={styles.body}>{fit.diagnostics.observations} komplexa värden · {fit.diagnostics.parameters} parametrar · effektiv Jacobian-dimension {fit.diagnostics.effectiveRank.toFixed(2)}. Inte antal oberoende fysiska observationer.</Text>
 <Text style={styles.body}>Signalpassning, träning {(100*fit.trainFit).toFixed(1)} % · undanhållna antennpar {(100*fit.holdoutFit).toFixed(1)} %.</Text>
 <Text style={styles.warn}>{fit.accepted?'Experimentell passning – inte verifierad geometri':'Avstår: '+fit.reason}</Text>
 <View style={styles.map}>{coords.map(y=><View key={y} style={styles.mapRow}>{fit.cells.filter(p=>p.z===slice&&p.y===y).map(p=><View key={p.x} style={[styles.pixel,{backgroundColor:color(fit.peak.magnitude>0?p.magnitude/fit.peak.magnitude:0)}]}/>)}</View>)}</View>
 {reveal&&result.target&&<Text style={styles.body}>Positionsfel {Math.hypot(fit.peak.x-result.target.x,fit.peak.y-result.target.y,fit.peak.z-result.target.z).toFixed(2)} mm · Dice {((commonLatticeDice(fit,result.target)??0)*100).toFixed(1)} %.</Text>}
 </View>)}
 <Text style={styles.heading}>Separat sfärmodell (starkt formantagande)</Text>
 <Text style={styles.warn}>Inte fri rekonstruktion. Modellen kan ge en felaktig sfär med god signalpassning.</Text>
 <Text style={styles.body}>{result.compact.accepted?'Experimentell passning':'Avstår: '+result.compact.reason} · undanhållet {(100*result.compact.holdoutFit).toFixed(1)} %.</Text>
 {result.compact.candidate&&<Text style={styles.body}>Modellcentrum ({result.compact.candidate.x}, {result.compact.candidate.y}, {result.compact.candidate.z}) mm · radie {result.compact.candidate.r} mm.</Text>}
 {reveal&&result.target&&result.compact.candidate&&<Text style={styles.body}>Sfärmodellens Dice {((compactDice(result.compact.candidate,result.target)??0)*100).toFixed(1)} %.</Text>}
 <AppButton label={reveal?'Dölj facit':'Visa facit och geometri'} secondary onPress={()=>setReveal(v=>!v)}/>
 </Card>}
 <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Linjär approximation till dispersiv FDTD. Antennpar hålls samman över frekvenser och polarisationer, men kommer från samma simulerade modell. Gruppgles variant är explorativ, inte en validerad förbättring. Ingen medicinsk avbildning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'},map:{backgroundColor:'#101d30',padding:4},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1}});
