import { useState,useRef } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { narrowSweep,narrowImage,type TissueSweep,type ViewGeometry,type Shape } from '@/vascular/tissue-wave';
import { physicalImage,ambiguityMap,type PhysicalImage,type AmbiguityResult } from '@/vascular/physical-inverse';
import type {Material} from '@/vascular/dielectric';

const cases:{label:string;shapes:Shape[];fatMm?:number}[]=[
 {label:'A',shapes:[{x:-12,z:28,rx:6,rz:6,material:'blood'}]},
 {label:'B',shapes:[{x:12,z:64,rx:5,rz:5,material:'blood'}]},
 {label:'C',shapes:[{x:0,z:48,rx:12,rz:18,material:'heart'}]},
 {label:'D',shapes:[],fatMm:12},
 {label:'E',shapes:[]}
];
const views:ViewGeometry[]=['front','perimeter'];
const rows=Array.from({length:16},(_,i)=>16+4*i);
const modes=['score','sensitivity','ambiguity'] as const;
const modeNames={score:'Kontrast',sensitivity:'Känslighet',ambiguity:'Tvetydighet'};
type Run={view:ViewGeometry;image:PhysicalImage;ambiguity:AmbiguityResult;old:ReturnType<typeof narrowImage>};
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function MultiAngleScreen(){
 const refs=useRef<Partial<Record<ViewGeometry,TissueSweep>>>({});
 const [selected,setSelected]=useState(0),[template,setTemplate]=useState<Material>('blood'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState<typeof modes[number]>('score'),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{runs:Run[];shapes:Shape[];fatMm:number;template:Material}|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  reset();setBusy(true);
  setTimeout(()=>{try{
   const runs=views.map(view=>{
    const opts={layout:'bounded' as const,freqs:[1,1.4],view};
    const ref=refs.current[view]??narrowSweep({...opts,collect:true});refs.current[view]=ref;
    const scan=c.shapes.length||c.fatMm?narrowSweep({...opts,shapes:c.shapes,fatMm:c.fatMm??10}):ref;
    return {view,image:physicalImage(ref,scan,{material:template}),ambiguity:ambiguityMap(ref,template),old:narrowImage(ref,scan)};
   });
   setResult({runs,shapes:c.shapes,fatMm:c.fatMm??10,template});
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 return <Screen title="Multi-angle RF Lab" subtitle="ScanIt Vascular v0.7 · syntetisk modell">
  <Card><Text style={styles.warn}>FORSKNINGSSIMULERING – ingen kroppsskanning</Text>
   <AppButton label="Öppna ScanIt RF Research v0.8" secondary onPress={()=>router.push('/vascular-nonlinear')} />
   <Text style={styles.body}>Avgränsad syntetisk torso. Fem frontantenner jämförs med sju front-/sidoantenner vid 1 och 1,4 GHz. Geometri och antal kanaler ändras samtidigt; ingen isolerad jämförelse av mätvinkel. Tung beräkning: kör helst på dator.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);reset();}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <Text style={styles.heading}>Antagen materialkontrast (inte vävnadsidentifiering)</Text>
   <View style={styles.row}>{(['blood','heart'] as const).map(m=><Pressable disabled={busy} key={m} onPress={()=>{setTemplate(m);reset();}} style={[styles.chip,template===m&&styles.active]}><Text style={styles.chipText}>{m==='blood'?'Blodliknande':'Hjärtliknande'}</Text></Pressable>)}</View>
   <AppButton label={busy?'Beräknar…':'Jämför antenngeometrier'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {result&&<Card>
   <Text style={styles.body}>Vald materialmall: {result.template}. Färg är ett modellvärde, aldrig sannolikhet eller anatomi.</Text>
   <View style={styles.row}>{modes.map(m=><Pressable key={m} onPress={()=>setMode(m)} style={[styles.chip,mode===m&&styles.active]}><Text style={styles.chipText}>{modeNames[m]}</Text></Pressable>)}</View>
   {result.runs.map(r=><View key={r.view}>
    <Text style={styles.heading}>{r.view==='front'?'Front':'Front + sidor'} · {r.image.channels} komplexa kanaler</Text>
    <View style={styles.map}>{rows.map(z=><View key={z} style={styles.mapRow}>{r.image.cells.filter(c=>c.z===z).map(c=>{
     const a=r.ambiguity.cells.find(p=>p.x===c.x&&p.z===c.z);
     const v=mode==='ambiguity'?a?.ambiguity??0:mode==='sensitivity'?c.sensitivity:c.score;
     return <View key={c.x} style={[styles.pixel,{backgroundColor:color(v)}]}/>;
    })}</View>)}</View>
    <Text style={styles.body}>Median positionslikhet: {r.ambiguity.median?.toFixed(3)??'—'}. Högt värde innebär att en annan position minst 12 mm bort kan ge liknande modellrespons.</Text>
    <Text style={styles.body}>Rått maximum x {r.image.peak.x}, z {r.image.peak.z} mm · relativ differens {(100*r.image.relative).toFixed(2)} %.</Text>
    <Text style={styles.warn}>{r.image.accepted?'Heuristisk spärr passerad – kan vara fel':'Avstår: '+r.image.reason}</Text>
    {reveal&&result.shapes.map((t,i)=><Text key={i} style={styles.body}>Facit {t.material} ({t.x}, {t.z}). Tidigare metod: {Math.hypot(t.x-r.old.peak.x,t.z-r.old.peak.z).toFixed(1)} mm fel. Materialmall: {Math.hypot(t.x-r.image.peak.x,t.z-r.image.peak.z).toFixed(1)} mm fel.</Text>)}
    {reveal&&!result.shapes.length&&<Text style={styles.body}>Inget mål i facit. {r.image.accepted?'Falsk detektion':'Spärren avstod'}.</Text>}
   </View>)}
   <AppButton label={reveal?'Dölj facit':'Visa facit och felmått'} secondary onPress={()=>setReveal(v=>!v)}/>
  </Card>}
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Materialmallen är en linjär approximation. Tvetydighetskartan är inte fysisk upplösning, och känslighet normaliseras separat för varje geometri. Ingen verifierad människovävnad, riktig sensor eller bredbandsdispersiv FDTD. Ingen användning på människor.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1}});
