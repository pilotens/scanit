import { useState,useRef } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { volumeSweep,volumeImage,type VolumeSweep,type VolumeResult,type VolumeTarget } from '@/vascular/volume';
import { dispersiveRun,transfer,relativeDifference,type DispersiveRun } from '@/vascular/dispersive';
const cases:{label:string;target:VolumeTarget|null;noise:number;seed:number}[]=[
 {label:'A',target:{x:8,y:-8,z:8,r:8,delta:2},noise:0,seed:1},
 {label:'B',target:{x:-5,y:7,z:-9,r:7,delta:2},noise:.002,seed:23},
 {label:'C',target:{x:0,y:0,z:16,r:4,delta:1},noise:.003,seed:91},
 {label:'D',target:null,noise:.003,seed:21},
 {label:'E',target:null,noise:0,seed:1},
];
const slices=[-16,-8,0,8,16];
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function VolumeScreen(){
 const ref=useRef<VolumeSweep|null>(null);
 const [selected,setSelected]=useState(0),[slice,setSlice]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reveal,setReveal]=useState(false),[result,setResult]=useState<{image:VolumeResult;target:VolumeTarget|null;noise:number}|null>(null);
 const [disp,setDisp]=useState<{pulse:DispersiveRun;pulseTone:number;toneFrozen:number}|null>(null);
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  setTimeout(()=>{try{const r=ref.current??volumeSweep({collect:true});ref.current=r;const scan=c.target?volumeSweep({target:c.target}):r;const image=volumeImage(r,scan,{noise:c.noise,seed:c.seed});setSlice(image.peak.z);setResult({image,target:c.target,noise:c.noise});}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 function runDisp(){
  if(busy)return;setBusy(true);setError('');setDisp(null);
  setTimeout(()=>{try{const pulse=dispersiveRun(),tone=dispersiveRun({mode:'tone'}),frozen=dispersiveRun({mode:'tone',frozen:true});if(!pulse.finite||!tone.finite||!frozen.finite)throw Error('Icke-finita fält');setDisp({pulse,pulseTone:relativeDifference(transfer(pulse,1),transfer(tone,1)),toneFrozen:relativeDifference(transfer(tone,1),transfer(frozen,1))});}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 return <Screen title="Volume & Wave Lab" subtitle="ScanIt RF Research · separata numeriska prototyper">
  <Card><Text style={styles.warn}>FORSKNING – INGEN KROPPSSKANNING</Text><AppButton label="Öppna Dispersive 3D Lab" secondary onPress={()=>router.push('/vascular-pulse-volume')} /><Text style={styles.body}>3D vektorfält (sex komponenter) i en homogen syntetisk fantom. 22³ celler, 4 mm framåtraster, 125 rekonstruktionsvoxlar, 6 virtuella antenner. Inga anatomiska vävnader i denna 3D-modell. Tunga beräkningar kan blockera gränssnittet; använd dator.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);setResult(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <AppButton label={busy?'Beräknar…':'Kör 3D-fantomrekonstruktion'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {result&&<Card>
   <Text style={styles.warn}>{result.image.accepted?'Experimentell kontrastkandidat – kan vara fel':'Avstår: '+result.image.reason}</Text>
   <Text style={styles.body}>Snitt z (mm), x och y från −16 till 16 mm. 8 mm voxelsteg är inte fysisk upplösning.</Text>
   <View style={styles.row}>{slices.map(z=><Pressable key={z} onPress={()=>setSlice(z)} style={[styles.chip,slice===z&&styles.active]}><Text style={styles.chipText}>{z}</Text></Pressable>)}</View>
   <View style={styles.map}>{slices.map(y=><View key={y} style={styles.mapRow}>{result.image.cells.filter(c=>c.z===slice&&c.y===y).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:color(c.score)},result.image.accepted&&c.x===result.image.peak.x&&c.y===result.image.peak.y&&c.z===result.image.peak.z&&styles.peak]}/>)}</View>)}</View>
   <Text style={styles.body}>Rått maximum ({result.image.peak.x}, {result.image.peak.y}, {result.image.peak.z}) mm · koherens {result.image.peak.score.toFixed(3)} · relativ signaldifferens {(100*result.image.relative).toFixed(2)} %. Spärr använder känd injicerad syntetisk brusnivå.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit'} secondary onPress={()=>setReveal(v=>!v)}/>
   {reveal&&<Text style={styles.body}>{result.target?'Facit ('+result.target.x+', '+result.target.y+', '+result.target.z+'). Rått positionsfel '+Math.hypot(result.target.x-result.image.peak.x,result.target.y-result.image.peak.y,result.target.z-result.image.peak.z).toFixed(2)+' mm.':'Ingen inklusion i facit. '+(result.image.accepted?'Falsk detektion.':'Spärren avstod.')}</Text>}
  </Card>}
  <Card><Text style={styles.heading}>Dispersiv vågsimulering (2D)</Text>
   <Text style={styles.body}>Positiva Debye-relaxationer approximerar Cole–Cole inom 0,3–3 GHz. En puls och två tonkörningar jämförs vid 1 GHz. Detta är ett numeriskt funktionstest, inte oberoende validering.</Text>
   <AppButton label={busy?'Beräknar…':'Kör dispersivt vågtest'} onPress={runDisp}/>
   {disp&&<><Text style={styles.body}>Puls mot dispersiv ton: {(100*disp.pulseTone).toFixed(3)} % komplex skillnad. Dispersiv mot frekvensfryst ton: {(100*disp.toneFrozen).toFixed(3)} %.</Text>
    <Text style={styles.body}>Pulsens fält vid två virtuella sonder (normaliserade värden). Visar samplade tidsserier från körningen, inte EKG.</Text>
    {disp.pulse.traces.map((trace,i)=>{const max=Math.max(1e-12,...trace.map(Math.abs));return <View key={i} style={styles.trace}>{Array.from({length:64},(_,j)=>{const v=trace[Math.min(trace.length-1,Math.floor(j*trace.length/64))]??0;return <View key={j} style={[styles.traceBar,{height:Math.max(1,Math.abs(v)/max*52),backgroundColor:v<0?'#517ca5':'#3aa38e'}]}/>;})}</View>})}
   </>}
  </Card>
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>3D-prototypen använder en homogen modell, enkel dämpningsrand, fasta material och linjär rekonstruktion. En separat dispersiv 3D-prototyp finns i Dispersive 3D Lab. Ingen verifierad rumslig konvergens eller fysisk mätning. Ingen medicinsk användning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},peak:{borderColor:'#fff',borderWidth:2},trace:{height:56,flexDirection:'row',alignItems:'center',backgroundColor:'#edf2f7'},traceBar:{flex:1}});
