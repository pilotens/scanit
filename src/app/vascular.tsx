import { useState } from 'react';
import { router } from 'expo-router';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { synth, reconstruct, type Target } from '@/vascular/reconstruction';

const scenarios: {label: string; target: Target | null}[] = [
  {label:'A',target:{x:-15,z:27}},
  {label:'B',target:{x:18,z:48}},
  {label:'C',target:{x:7,z:35}},
  {label:'D',target:{x:-27,z:66}},
  {label:'Kontroll',target:null},
];
const levels = [0.03,0.08,0.15];
const depths = Array.from({length:25},(_,i)=>6+i*3);
function shade(score: number) {
  const v=Math.max(0,Math.min(1,score));
  return 'rgb('+Math.round(15+235*v*v)+','+Math.round(25+185*v)+','+Math.round(45+50*v)+')';
}
export default function VascularScreen() {
  const [selected,setSelected]=useState(0);
  const [noise,setNoise]=useState(0.08);
  const [seed,setSeed]=useState(1);
  const [reveal,setReveal]=useState(false);
  const [run,setRun]=useState<{target:Target|null;result:ReturnType<typeof reconstruct>;noise:number;seed:number}|null>(null);
  function scan(){
    const target=scenarios[selected]?.target??null;
    setReveal(false);
    setRun({target,result:reconstruct(synth(target,noise,seed)),noise,seed});
  }
  const peak=run?.result.peak;
  const error=run?.target&&peak?Math.hypot(run.target.x-peak.x,run.target.z-peak.z):null;
  return <Screen title="ScanIt Vascular" subtitle="RF-forskningslaboratorium · endast syntetiska data">
    <Card>
      <Text style={styles.warn}>SIMULERING · ingen RF-sensor ansluten</Text>
      <AppButton label="Öppna ScanIt Phone-Only" onPress={()=>router.push('/acoustic-replay')} />
      <AppButton label="Öppna ScanIt RF MVP" onPress={()=>router.push('/vascular-calibrated')} />
      <AppButton label="Avancerade forskningslaboratorier" secondary onPress={()=>router.push('/vascular-geometry')} />
      <Text style={styles.body}>Modell av en pulserande punktreflektor i ett homogent medium. Ingen verklig kärlbild eller medicinsk bedömning.</Text>
      <Text style={styles.heading}>Testscenario (facit dolt)</Text>
      <View style={styles.row}>{scenarios.map((s,i)=><Pressable key={s.label} onPress={()=>{setSelected(i);setRun(null);setReveal(false);}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{s.label}</Text></Pressable>)}</View>
      <Text style={styles.heading}>Syntetisk brusnivå (relativ)</Text>
      <View style={styles.row}>{levels.map(n=><Pressable key={n} onPress={()=>{setNoise(n);setRun(null);}} style={[styles.chip,noise===n&&styles.active]}><Text style={styles.chipText}>{n}</Text></Pressable>)}</View>
      <Text style={styles.body}>Brusfrö: {seed}</Text>
      <AppButton label="Byt brusfrö" secondary onPress={()=>{setSeed(s=>s+1);setRun(null);}} />
      <AppButton label="Simulera och rekonstruera" onPress={scan} />
    </Card>
    {run&&<Card>
      <Text style={styles.heading}>Rekonstruktion av differentialsignal</Text>
      <Text style={styles.body}>10 antennpositioner · 19 sändar-/mottagarpar · 17 frekvenser · {run.result.channels} komplexa observationer</Text>
      <Text style={styles.body}>1–5 GHz i förenklad modell · x: −48 till +48 mm · z: 6 till 78 mm</Text>
      <View accessibilityLabel="Syntetisk RF-koherenskarta" style={styles.map}>
        {depths.map(z=><View key={z} style={styles.mapRow}>
          {run.result.cells.filter(c=>c.z===z).map(c=>{
            const isPeak=run.result.localized&&c.x===peak?.x&&c.z===peak?.z;
            const truth=reveal&&run.target!==null&&Math.abs(c.x-run.target.x)<=1.5&&Math.abs(c.z-run.target.z)<=1.5;
            return <View key={c.x} style={[styles.pixel,{backgroundColor:shade(c.score)},isPeak&&styles.peak,truth&&styles.truth]} />;
          })}
        </View>)}
      </View>
      <View style={styles.legend}><Text style={styles.body}>Vänster −48 mm</Text><Text style={styles.body}>+48 mm höger</Text></View>
      <Text style={styles.body}>Djup ökar nedåt. Mörkt = låg modellkoherens; ljust = hög. Vit markering = uppskattat maximum; turkos = närmaste gridcell till facit.</Text>
      <Text style={styles.heading}>{run.result.localized&&peak?'Modellmaximum: x '+peak.x+' mm, z '+peak.z+' mm':'Ingen lokalisering över demotröskeln'}</Text>
      <Text style={styles.body}>Maximal koherens: {run.result.peak.score.toFixed(3)} (demotröskel 0,25; ej sannolikhet eller kliniskt mått)</Text>
      <AppButton label={reveal?'Dölj facit':'Visa facit'} secondary onPress={()=>setReveal(v=>!v)} />
      {reveal&&<Text style={styles.body}>{run.target?'Facit: x '+run.target.x+' mm, z '+run.target.z+' mm. '+(run.result.localized&&error!==null?'Positionsfel: '+error.toFixed(2)+' mm.':'Målet lokaliserades inte.'):'Facit: ingen reflektor. '+(run.result.localized?'Falsk detektion.':'Korrekt negativt i simuleringen.')}</Text>}
    </Card>}
    <Card><Text style={styles.heading}>Modellens begränsningar</Text><Text style={styles.body}>Samma förenklade utbredningsmodell används för syntes och rekonstruktion. Ingen anatomi, verklig antenn, multipath, kalibrering eller validerad vävnadsfysik. Gridsteget 3 mm är inte fysisk upplösning. Använd inte på människor eller för diagnostik.</Text></Card>
  </Screen>;
}
const styles=StyleSheet.create({
  warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},
  heading:{fontSize:16,fontWeight:'700',color:'#142b37',marginTop:8},
  body:{fontSize:13,lineHeight:20,color:'#475569'},
  row:{flexDirection:'row',flexWrap:'wrap',gap:6},
  chip:{backgroundColor:'#edf2f7',padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2'},
  active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},
  chipText:{color:'#142b37',fontWeight:'600'},
  map:{backgroundColor:'#0f192d',marginVertical:8,padding:2},
  mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},
  peak:{borderWidth:1,borderColor:'#fff'},truth:{borderWidth:2,borderColor:'#00f5d4'},
  legend:{flexDirection:'row',justifyContent:'space-between'},
});
