import { useState,useRef } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { dielectric,pathLoss,type Material } from '@/vascular/dielectric';
import { narrowSweep,narrowImage,type Layout,type Shape,type TissueSweep,type TissueImage } from '@/vascular/tissue-wave';
const names:{name:string;key:Material}[]=[{name:'Hud (torr)',key:'skin'},{name:'Fett',key:'fat'},{name:'Muskel',key:'muscle'},{name:'Blod',key:'blood'},{name:'Kortikalt ben',key:'bone'},{name:'Lunga (inflaterad)',key:'lung'},{name:'Hjärta',key:'heart'},{name:'Aorta',key:'aorta'}];
const cases:{label:string;layout:Layout;shapes:Shape[];fatMm?:number}[]=[
 {label:'A',layout:'layers',shapes:[{x:-12,z:28,rx:6,rz:6,material:'blood'}]},
 {label:'B',layout:'layers',shapes:[{x:12,z:60,rx:6,rz:6,material:'blood'}]},
 {label:'C',layout:'thorax',shapes:[{x:0,z:48,rx:12,rz:18,material:'heart'}]},
 {label:'D',layout:'layers',shapes:[],fatMm:12},
 {label:'E',layout:'layers',shapes:[]},
];
const modes=['score','sensitivity','weighted'] as const;
const labels={score:'Koherens',sensitivity:'Modellkänslighet',weighted:'Viktad karta'};
const reasons={'weak-residual':'Avstår: svag signaldifferens','reference-mismatch':'Avstår: stor referensavvikelse','low-coherence':'Avstår: låg koherens','depth-unstable':'Avstår: instabil lokalisering','candidate':'Modellmaximum passerar heuristisk spärr – kan vara fel'};
const rows=Array.from({length:16},(_,i)=>16+4*i);
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function TissueScreen(){
 const refs=useRef<Partial<Record<Layout,TissueSweep>>>({});
 const [freq,setFreq]=useState(1),[selected,setSelected]=useState(0),[mode,setMode]=useState<typeof modes[number]>('score'),[reveal,setReveal]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [result,setResult]=useState<{image:TissueImage;shapes:Shape[];fatMm:number;layout:Layout}|null>(null);
 const image=result?.image;
 const attenuation=pathLoss([{material:'skin',mm:2},{material:'fat',mm:10},{material:'muscle',mm:30}],freq);
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  setTimeout(()=>{try{
   const ref=refs.current[c.layout]??narrowSweep({layout:c.layout,collect:true});
   refs.current[c.layout]=ref;
   const scan=c.shapes.length||c.fatMm?narrowSweep({layout:c.layout,shapes:c.shapes,fatMm:c.fatMm??10}):ref;
   setResult({image:narrowImage(ref,scan),shapes:c.shapes,layout:c.layout,fatMm:c.fatMm??10});
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 return <Screen title="Tissue Simulation Lab" subtitle="ScanIt Vascular v0.6 · syntetiska modeller">
  <Card><Text style={styles.warn}>FORSKNINGSSIMULERING – ingen kroppsskanning</Text>
   <AppButton label="Öppna Multi-angle RF Lab v0.7" secondary onPress={()=>router.push('/vascular-multiangle')} />
   <Text style={styles.body}>Gabriel 1996, fyra Cole–Cole-dispersioner. Nominella litteraturparametrar, inte individuella vävnadsmätningar.</Text>
   <View style={styles.row}>{[.6,1,1.4,2.4,3].map(f=><Pressable key={f} onPress={()=>setFreq(f)} style={[styles.chip,freq===f&&styles.active]}><Text style={styles.chipText}>{f} GHz</Text></Pressable>)}</View>
   {names.map(n=>{const p=dielectric(n.key,freq);return <View key={n.key} style={styles.entry}><Text style={styles.heading}>{n.name}</Text><Text style={styles.body}>εr {p.er.toFixed(2)} · σ {p.sigma.toFixed(3)} S/m · {p.attenuationDbCm.toFixed(2)} dB/cm · λ {p.wavelengthMm.toFixed(1)} mm</Text></View>})}
   <Text style={styles.body}>Exempel, enkel väg genom 2 mm hud + 10 mm fett + 30 mm muskel: {attenuation.toFixed(2)} dB absorption. Två vägar: {(attenuation*2).toFixed(2)} dB. Exkluderar gränsreflektioner, spridning, antenner och geometri; inte mätbart djup.</Text>
  </Card>
  <Card><Text style={styles.heading}>Frekvenssamplad vågsimulering</Text><Text style={styles.body}>Tre separata smalbandsmodeller (0,6 / 1 / 1,4 GHz). Vävnadsegenskaper hålls konstanta inom varje körning. Syntetiska skikt eller schematisk modell med ben- och lungregioner. Tung beräkning: kör helst på dator.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);setResult(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <AppButton label={busy?'Beräknar…':'Kör vävnadssimulering'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {image&&result&&<Card>
   <Text style={styles.warn}>{reasons[image.reason]}</Text>
   <View style={styles.row}>{modes.map(m=><Pressable key={m} onPress={()=>setMode(m)} style={[styles.chip,mode===m&&styles.active]}><Text style={styles.chipText}>{labels[m]}</Text></Pressable>)}</View>
   <Text style={styles.body}>x −36 till 36 mm · z 16 till 76 mm · 30 komplexa observationer. Kartorna visar modellvärden, inte anatomi eller sannolikhet.</Text>
   <View style={styles.map}>{rows.map(z=><View key={z} style={styles.mapRow}>{image.cells.filter(c=>c.z===z).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:color(c[mode])}]}/>)}</View>)}</View>
   <Text style={styles.body}>Rått maximum x {image.peak.x}, z {image.peak.z} mm · viktat maximum x {image.weightedPeak.x}, z {image.weightedPeak.z} mm · relativ signaldifferens {(100*image.relative).toFixed(2)} %.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit och positionsfel'} secondary onPress={()=>setReveal(v=>!v)}/>
   {reveal&&<><Text style={styles.body}>Facit: {result.shapes.length} inklusioner · {result.layout} · fett {result.fatMm} mm.</Text>
   {result.shapes.map((s,i)=><Text key={i} style={styles.body}>{s.material}: x {s.x}, z {s.z}, halvaxlar {s.rx}/{s.rz} mm. Rått positionsfel {Math.hypot(s.x-image.peak.x,s.z-image.peak.z).toFixed(1)} mm.</Text>)}
   {!result.shapes.length&&<Text style={styles.body}>{image.accepted?'Falsk detektion':'Spärren avstod från kandidat'}</Text>}</>}
  </Card>}
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Inte bredbandig dispersiv FDTD. Ingen verifierad nätoch tidskonvergens, ingen validerad bröstanatomi, ingen SAR-beräkning. Referensmodellen är idealiserad och samma solver används i framåt- och inversmodellen. En passerad spärr är inte en korrekt detektion. Ingen användning på människor.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},entry:{paddingVertical:4},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1}});
