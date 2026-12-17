import { useState, useMemo } from 'react';
import { router } from 'expo-router';
import { topology } from '@/vascular/topology';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { simulate, recover, assess, thickness, truthCells, type Scenario, type GeometryResult } from '@/vascular/geometry';

const scenarios: {label:string;value:Scenario}[]=[{label:'A',value:'straight'},{label:'B',value:'wide'},{label:'C',value:'branch'},{label:'D',value:'deep'},{label:'Kontroll',value:'none'}];
const depths=Array.from({length:25},(_,i)=>6+i*3);
const modes=['mean','pulse','mask','skeleton'] as const;
type Mode=typeof modes[number];
const modeLabels:Record<Mode,string>={mean:'Medelkontrast',pulse:'Pulsdifferens',mask:'Segmentering',skeleton:'Centrumlinje'};
function shade(v:number){
  const n=Math.max(0,Math.min(1,v));
  return 'rgb('+Math.round(15+235*n*n)+','+Math.round(25+185*n)+','+Math.round(45+50*n)+')';
}
export default function GeometryScreen(){
  const [scenario,setScenario]=useState<Scenario>('straight');
  const [noise,setNoise]=useState(.06);
  const [mismatch,setMismatch]=useState(.012);
  const [seed,setSeed]=useState(1);
  const [mode,setMode]=useState<Mode>('mean');
  const [reveal,setReveal]=useState(false);
  const [probe,setProbe]=useState<{x:number;z:number}|null>(null);
  const [error,setError]=useState('');
  const [run,setRun]=useState<{scenario:Scenario;result:GeometryResult}|null>(null);
  function reset(){setRun(null);setReveal(false);setProbe(null);setError('');}
  function scan(){
    reset();
    try{setRun({scenario,result:recover(simulate(scenario,noise,seed,mismatch))});}
    catch(e){setError(e instanceof Error?e.message:'Rekonstruktionen misslyckades');}
  }
  const graph=useMemo(()=>run?topology(run.result.cells):null,[run]);
  const graphKeys=useMemo(()=>new Set(graph?.points.map(p=>p.x+':'+p.z)??[]),[graph]);
  const endKeys=useMemo(()=>new Set(graph?.ends.map(p=>p.x+':'+p.z)??[]),[graph]);
  const metrics=run&&reveal?assess(run.scenario,run.result):null;
  const truth=run&&reveal?truthCells(run.scenario):null;
  const width=run&&probe?thickness(run.result,probe.x,probe.z):null;
  const mask=run?.result.cells.filter(c=>c.mask)??[];
  const minDepth=mask.length?Math.min(...mask.map(c=>c.z)):null;
  const maxDepth=mask.length?Math.max(...mask.map(c=>c.z)):null;
  return <Screen title="Vascular Geometry" subtitle="ScanIt RF Lab v0.3 · syntetisk 2D-rekonstruktion">
    <Card>
      <Text style={styles.warn}>SIMULERING · ingen fysisk RF-skanner</Text>
      <AppButton label="Öppna Fullwave RF Lab v0.4" secondary onPress={()=>router.push('/vascular-fullwave')} />
      <Text style={styles.body}>Modeller av rörformade kontraster med två radietillstånd (±8 %). Ingen anatomisk eller diagnostisk bild. Beräkningen kan tillfälligt blockera gränssnittet på långsammare enheter.</Text>
      <Text style={styles.heading}>Scenario (facit dolt)</Text>
      <View style={styles.row}>{scenarios.map(s=><Pressable key={s.value} onPress={()=>{setScenario(s.value);reset();}} style={[styles.chip,scenario===s.value&&styles.active]}><Text style={styles.chipText}>{s.label}</Text></Pressable>)}</View>
      <Text style={styles.heading}>Relativt brus</Text>
      <View style={styles.row}>{[.03,.06,.08,.12].map(n=><Pressable key={n} onPress={()=>{setNoise(n);reset();}} style={[styles.chip,noise===n&&styles.active]}><Text style={styles.chipText}>{n}</Text></Pressable>)}</View>
      <Text style={styles.heading}>Parameter för modellavvikelse</Text>
      <View style={styles.row}>{[0,.012,.018,.02,.06].map(n=><Pressable key={n} onPress={()=>{setMismatch(n);reset();}} style={[styles.chip,mismatch===n&&styles.active]}><Text style={styles.chipText}>{n}</Text></Pressable>)}</View>
      <Text style={styles.body}>Brusfrö: {seed}</Text>
      <AppButton label="Byt brusfrö" secondary onPress={()=>{setSeed(s=>s+1);reset();}} />
      <AppButton label="Rekonstruera geometrin" onPress={scan}/>
      {!!error&&<Text style={styles.warn}>{error}</Text>}
    </Card>
    {run&&<Card>
      <Text style={styles.heading}>{run.result.detected?'Syntetisk kontrast segmenterad':'Ingen segmentering över demogränsen'}</Text>
      <Text style={styles.body}>{run.result.channels} komplexa observationspar · 34 antennpar · 17 frekvenser · 825 pixlar</Text>
      <View style={styles.row}>{modes.map(m=><Pressable key={m} onPress={()=>setMode(m)} style={[styles.chip,mode===m&&styles.active]}><Text style={styles.chipText}>{modeLabels[m]}</Text></Pressable>)}</View>
      <Text style={styles.body}>x: −48 till +48 mm · djup: 6 till 78 mm, ökande nedåt. Tryck på kartan för att inspektera en pixel.</Text>
      <View style={styles.map} accessibilityLabel="Syntetisk kontrastkarta">
        {depths.map(z=><View key={z} style={styles.mapRow}>
          {run.result.cells.filter(c=>c.z===z).map(c=>{
            const v=mode==='mask'?Number(c.mask):mode==='mean'?c.mean/Math.max(run.result.peak,1e-12):c.pulse/Math.max(run.result.pulsePeak,1e-12);
            const selected=probe?.x===c.x&&probe?.z===c.z;
            const key=c.x+':'+c.z;
            const color=mode==='skeleton'?(endKeys.has(key)?'#ffd27a':graphKeys.has(key)?'#50e0c3':c.mask?'#284457':'#0f192d'):shade(v);
            return <Pressable key={c.x} onPress={()=>setProbe({x:c.x,z:c.z})} style={[styles.pixel,{backgroundColor:color},selected&&styles.selected]} />;
          })}
        </View>)}
      </View>
      <Text style={styles.body}>Signalpassning: {(100*run.result.quality).toFixed(1)} % · pulsdifferens: {(100*run.result.pulseQuality).toFixed(1)} %. Inte träffsäkerhet, konfidens eller diagnostik.</Text>
      <Text style={styles.body}>Segmenterad utbredning i djup: {minDepth===null?'—':minDepth+'–'+maxDepth+' mm'}. Area: {mask.length*9} mm².</Text>
      {graph&&<View>
        <Text style={styles.heading}>Centrumlinje och topologi</Text>
        <Text style={styles.body}>Komponenter i mask: {graph.maskComponents} · i centrumlinje: {graph.skeletonComponents} · ändpunkter: {graph.ends.length} · förgreningskluster: {graph.junctions.length} · oberoende cykler: {graph.cycleRank}.</Text>
        <Text style={styles.body}>Centrumlinjens totala graflängd: {graph.length.toFixed(1)} mm. Inkluderar eventuella falska grenar och loopar.</Text>
        <Text style={styles.body}>Ekvivalent diameter (rak kapselmodell): {graph.width===null?'avstår – modellen är inte tillämplig':graph.width.toFixed(1)+' mm'}. Ej lokal diameter eller medicinsk mätning.</Text>
        {graph.cycleRank>0&&<Text style={styles.warn}>Centrumlinjen innehåller en loop. Topologin kan vara felaktig.</Text>}
        {mode==='skeleton'&&<Text style={styles.body}>Turkos: centrumlinje. Gul: ändpunkt. Dämpad blå: segmenterad mask.</Text>}
      </View>}
      {probe&&<Text style={styles.body}>Vald pixel: x {probe.x} mm, z {probe.z} mm. Lokal masktjocklek: {width===null?'ej skattningsbar':width.toFixed(1)+' mm'}. Detta är diameterproxy för en inskriven cirkel, inte en validerad kärldiameter.</Text>}
      <AppButton label={reveal?'Dölj facit':'Visa facit och felmått'} secondary onPress={()=>setReveal(v=>!v)}/>
      {metrics&&truth&&<>
        <Text style={styles.heading}>Facit (enbart för validering)</Text>
        <View style={styles.map}>{depths.map(z=><View key={z} style={styles.mapRow}>{truth.filter(c=>c.z===z).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:c.mask?'#4ed2bc':'#0f192d'}]}/>)}</View>)}</View>
        <Text style={styles.body}>Scenario: {run.scenario}. Dice-överlappning: {metrics.dice===null?'ej definierad (tomma masker)':(metrics.dice*100).toFixed(1)+' %'}. Facitarea: {metrics.truthArea} mm².</Text>
        <Text style={styles.body}>Ändpunkter inom 3 mm från mask: {metrics.endpoints.filter(p=>p.covered).length}/{metrics.endpoints.length}. Visar inte att grenarna är sammanhängande.</Text>
        <Text style={styles.body}>Felaktiga positiva pixlar: {metrics.fp}. Missade pixlar: {metrics.fn}.</Text>
      </>}
    </Card>}
    <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Förenklad framåtmodell med finare raster och avvikande utbredning, inte oberoende Maxwell-solver. Känd bakgrund antas borttagen; ingen antennkalibrering, multipath eller validerad vävnad. Två syntetiska faser, inte kontinuerlig pulsmätning. 3 mm raster är inte fysisk upplösning. Använd endast för simulering.</Text></Card>
  </Screen>;
}
const styles=StyleSheet.create({
  warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:16,fontWeight:'700',color:'#142b37',marginTop:8},body:{fontSize:13,lineHeight:20,color:'#475569'},
  row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{backgroundColor:'#edf2f7',padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},
  map:{backgroundColor:'#0f192d',marginVertical:8,padding:2},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},selected:{borderColor:'#fff',borderWidth:1},
});
