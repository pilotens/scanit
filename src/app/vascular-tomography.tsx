import { useState,useRef } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { sweep,prepareImaging,type Sweep,type Inclusion } from '@/vascular/fullwave';
import { assessMulti,matchTargets,type TomographyResult } from '@/vascular/tomography';
const cases:{label:string;targets:Inclusion[];shift?:number;noise?:number;seed?:number}[]=[
 {label:'A',targets:[{x:-16,z:28,r:6,delta:3},{x:20,z:48,r:8,delta:4}]},
 {label:'B',targets:[{x:-20,z:44,r:6,delta:4},{x:20,z:44,r:6,delta:4}]},
 {label:'C',targets:[{x:-24,z:32,r:5,delta:4},{x:20,z:36,r:6,delta:4},{x:0,z:60,r:5,delta:4}]},
 {label:'D',targets:[{x:-4,z:40,r:4,delta:4},{x:8,z:40,r:4,delta:4}]},
 {label:'E',targets:[],shift:4},
 {label:'F',targets:[],noise:.005},
 {label:'G',targets:[{x:-16,z:28,r:6,delta:3},{x:20,z:48,r:8,delta:4}],shift:4,noise:.005},
 {label:'H',targets:[{x:0,z:60,r:3,delta:1}]},
 {label:'I',targets:[{x:-24,z:40,r:7,delta:5},{x:12,z:56,r:4,delta:3}],noise:.006,seed:79},
 {label:'J',targets:[{x:-4,z:48,r:3,delta:4},{x:4,z:48,r:3,delta:4}],noise:.002,seed:90},
 {label:'K',targets:[],noise:.015,seed:81},
 {label:'L',targets:[]},
];
const rows=Array.from({length:16},(_,i)=>12+4*i);
const reasons={ 'weak-residual':'Avstår: svag signaldifferens','poor-fit':'Avstår: låg signalanpassning','unstable':'Avstår: instabila kandidater','candidates':'Experimentella kandidater passerar modellspärren' };
function color(v:number){const x=Math.max(0,Math.min(1,v));return 'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function TomographyScreen(){
 const refs=useRef<{ref:Sweep;alts:Sweep[]}|null>(null);
 const [selected,setSelected]=useState(0),[agreement,setAgreement]=useState(true),[reveal,setReveal]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [result,setResult]=useState<{image:TomographyResult;targets:Inclusion[];shift:number;noise:number}|null>(null);
 const image=result?.image;
 const metrics=result&&reveal?matchTargets(result.image,result.targets,4):null;
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  setTimeout(()=>{try{
   if(!refs.current)refs.current={ref:sweep({collect:true}),alts:[sweep({layerShift:2}),sweep({layerShift:-2})]};
   const {ref,alts}=refs.current;
   const scan=c.targets.length||c.shift?sweep({targets:c.targets,layerShift:c.shift??0}):ref;
   const system=prepareImaging(ref,scan,{noise:c.noise??0,seed:c.seed??42,nuisance:alts});
   setResult({image:assessMulti(system),targets:c.targets,shift:c.shift??0,noise:c.noise??0});
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 return <Screen title="Multi-target RF Lab" subtitle="ScanIt Vascular v0.5 · syntetisk inversion">
  <Card><Text style={styles.warn}>FORSKNINGSSIMULERING · ingen fysisk RF-sensor</Text>
   <AppButton label="Öppna Tissue Simulation Lab v0.6" secondary onPress={()=>router.push('/vascular-tissue')} />
   <Text style={styles.body}>Iterativ positiv gles rekonstruktion av flera kontraster. Frekvensdelning används för att kontrollera stabilitet, inte som oberoende validering. Beräkningen kan blockera gränssnittet; använd dator för tunga tester.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);setResult(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <AppButton label={busy?'Beräknar…':'Kör iterativ RF-rekonstruktion'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {image&&result&&<Card>
   <Text style={styles.heading}>{reasons[image.reason]}</Text>
   <Text style={styles.body}>Antal kandidater efter spärr: {image.accepted.length}. Noll kandidater utesluter inte en struktur.</Text>
   <AppButton label={agreement?'Visa gles kontrastkarta':'Visa frekvensöverensstämmelse'} secondary onPress={()=>setAgreement(v=>!v)}/>
   <Text style={styles.body}>{agreement?'Frekvensöverensstämmelse (heuristik)':'Normaliserade rekonstruktionskoefficienter'} · x −36 till 36 mm · z 12 till 72 mm</Text>
   <View style={styles.map}>{rows.map(z=><View key={z} style={styles.mapRow}>{image.cells.filter(c=>c.z===z).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:color(agreement?c.agreement:c.value)},image.accepted.some(p=>p.x===c.x&&p.z===c.z)&&styles.peak]}/>)}</View>)}</View>
   <Text style={styles.body}>Vit markering: kandidat efter modellspärr. Färg är inte vävnadstyp, fysisk kontrast eller sannolikhet.</Text>
   <Text style={styles.body}>Signalpassning: {(100*image.fit).toFixed(1)} % · relativ signaldifferens: {(100*image.relative).toFixed(2)} %.</Text>
   <Text style={styles.body}>Frekvensdel A: {(100*image.evenFit).toFixed(1)} % · B: {(100*image.oddFit).toFixed(1)} %. Gemensam referensprojektion innebär att delarna inte är oberoende.</Text>
   <AppButton label={reveal?'Dölj facit':'Visa facit och felmått'} secondary onPress={()=>setReveal(v=>!v)}/>
   {metrics&&<><Text style={styles.body}>Facit: {result.targets.length} kontraster · skiktförskjutning {result.shift} mm · brus {result.noise}.</Text>
    <Text style={styles.body}>Matchade inom 4 mm: {metrics.matched}/{result.targets.length} · missade: {metrics.missed} · extra: {metrics.extra} · genomsnittligt positionsfel: {metrics.meanError===null?'ej definierat':metrics.meanError.toFixed(2)+' mm'}.</Text>
    {(metrics.missed>0||metrics.extra>0)&&<Text style={styles.warn}>Testfall med ofullständig eller felaktig lokalisering.</Text>}
   </>}
  </Card>}
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Ingen faktisk kroppsskanning. Trösklar är heuristiska, inte kliniskt kalibrerade. Kandidater separeras minst 12 mm i efterbearbetningen; tätare mål kan slås samman. Svaga mål kan förkastas. Vävnadsbiblioteket är en separat 2,4 GHz-referens, inte en aktiv bredbandsmodell.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:16,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},peak:{borderColor:'#fff',borderWidth:1}});
