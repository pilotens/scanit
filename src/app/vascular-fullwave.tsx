import { useState,useRef } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { sweep,imageFromSweeps,evaluate,type Inclusion,type Sweep,type WaveImage } from '@/vascular/fullwave';
const cases:{label:string;target:Inclusion|null;shift:number;noise:number;seed:number}[]=[
 {label:'A',target:{x:-16,z:28,r:6,delta:3},shift:0,noise:0,seed:1},
 {label:'B',target:{x:20,z:48,r:8,delta:4},shift:0,noise:0,seed:1},
 {label:'C',target:{x:0,z:60,r:6,delta:5},shift:0,noise:0,seed:1},
 {label:'D',target:{x:9,z:39,r:5,delta:3},shift:0,noise:.005,seed:22},
 {label:'E',target:{x:-12,z:52,r:6,delta:3},shift:2,noise:0,seed:1},
 {label:'Kontroll 1',target:null,shift:0,noise:0,seed:1},
 {label:'Kontroll 2',target:null,shift:0,noise:.005,seed:23},
 {label:'Kontroll 3',target:null,shift:2,noise:0,seed:1},
 {label:'Kontroll 4',target:null,shift:4,noise:0,seed:1},
 {label:'F',target:{x:16,z:44,r:6,delta:4},shift:4,noise:.005,seed:44},
];
const rows=Array.from({length:16},(_,i)=>12+4*i);
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function FullwaveScreen(){
 const refs=useRef<{ref:Sweep;alts:Sweep[]}|null>(null);
 const [selected,setSelected]=useState(0),[corrected,setCorrected]=useState(true),[reveal,setReveal]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [result,setResult]=useState<{raw:WaveImage;corrected:WaveImage;target:Inclusion|null;shift:number;noise:number}|null>(null);
 const image=result?(corrected?result.corrected:result.raw):null;
 const metrics=image&&result&&reveal?evaluate(image,result.target):null;
 function run(){
  if(busy)return;
  const c=cases[selected];if(!c)return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  // Yield once so the busy label can paint. Solver is synchronous, not a background worker.
  setTimeout(()=>{try{
   if(!refs.current)refs.current={ref:sweep({collect:true}),alts:[sweep({layerShift:2}),sweep({layerShift:-2})]};
   const {ref,alts}=refs.current;
   const scan=c.target||c.shift?sweep({target:c.target,layerShift:c.shift}):ref;
   const opts={noise:c.noise,seed:c.seed};
   setResult({raw:imageFromSweeps(ref,scan,opts),corrected:imageFromSweeps(ref,scan,{...opts,nuisance:alts}),target:c.target,shift:c.shift,noise:c.noise});
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 return <Screen title="Fullwave RF Lab" subtitle="ScanIt Vascular v0.4 · syntetiska FDTD-data">
  <Card><Text style={styles.warn}>FORSKNINGSSIMULERING · ingen fysisk sensor</Text>
   <AppButton label="Öppna Multi-target RF Lab v0.5" secondary onPress={()=>router.push('/vascular-tomography')} />
   <Text style={styles.body}>Sju virtuella antenner, fyra konstgjorda materialskikt, 105 komplexa observationer. Dold cirkulär kontrast. Ingen verklig vävnad eller medicinsk bild. Beräkningen kan blockera appen tillfälligt; använd dator för tunga tester.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);setResult(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <AppButton label={busy?'Beräknar…':'Kör FDTD och rekonstruera'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {image&&result&&<Card>
   <Text style={styles.heading}>{image.detected?'Kontrast över experimentell demogräns':'Ingen kontrast över demogränsen'}</Text>
   <AppButton label={corrected?'Visa okorrigerad bild':'Visa referenskorrigerad bild'} secondary onPress={()=>setCorrected(v=>!v)}/>
   <Text style={styles.body}>{corrected?'Referensstörningar projicerade':'Utan referenskorrigering'} · x −36 till 36 mm · z 12 till 72 mm</Text>
   <View style={styles.map}>{rows.map(z=><View key={z} style={styles.mapRow}>{image.cells.filter(c=>c.z===z).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:color(c.score)},image.detected&&c.x===image.peak.x&&c.z===image.peak.z&&styles.peak]}/>)}</View>)}</View>
   <Text style={styles.body}>Positiv modellkoherens: {image.peak.score.toFixed(3)}. Inte sannolikhet. {image.detected?'Maximum x '+image.peak.x+' mm, z '+image.peak.z+' mm.':''}</Text>
   <Text style={styles.body}>Relativ signaldifferens: {(100*image.rawRelativeResidual).toFixed(2)} % före och {(100*image.relativeResidual).toFixed(2)} % efter vald bearbetning.</Text>
   <Text style={styles.warn}>Referensavvikelser kan skapa falska strukturer. Även ett högt värde kan vara ett artefaktmaximum.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit och felmått'} secondary onPress={()=>setReveal(v=>!v)}/>
   {metrics&&<><Text style={styles.body}>Facit: {result.target?'x '+result.target.x+' mm, z '+result.target.z+' mm, radie '+result.target.r+' mm':'ingen inklusion'} · skiktförskjutning {result.shift} mm · brus {result.noise}.</Text>
    <Text style={styles.body}>Positionsfel: {metrics.error===null?'ej definierat':metrics.error.toFixed(2)+' mm'} · Dice: {metrics.dice===null?'ej definierat':(metrics.dice*100).toFixed(1)+' %'}.</Text>
    {metrics.correctNegative!==null&&<Text style={metrics.correctNegative?styles.body:styles.warn}>{metrics.correctNegative?'Korrekt negativt i simuleringen':'Falsk detektion i simuleringen'}</Text>}
   </>}
  </Card>}
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Referensfält från samma numeriska solver, linjär approximation av spridning, idealiserad känd bakgrund. 2 mm FDTD-raster och 4 mm bildraster är inte mätupplösning. Ingen verifierad vävnadsfysik, ingen medicinsk användning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:16,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},peak:{borderColor:'#fff',borderWidth:1}});
