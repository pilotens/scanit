import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet,Platform } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume } from '@/vascular/tissue-volume';
import { refineMaterial,type MaterialRefinement } from '@/vascular/refine-material';
import { compareHypotheses,materialHypothesisFixture } from '@/vascular/material-hypotheses';
const grid=Array.from({length:729},(_,i)=>({x:-16+4*(i%9),y:-16+4*(Math.floor(i/9)%9),z:-16+4*Math.floor(i/81)}));
const kinds=['x','y','null'] as const;
const labels={x:'X-riktad',y:'Y-riktad',null:'Tom'};
export default function MaterialHypothesisScreen(){
 const [kind,setKind]=useState<typeof kinds[number]>('x'),[tolerance,setTolerance]=useState(.12),[busy,setBusy]=useState(false),[error,setError]=useState(''),[results,setResults]=useState<MaterialRefinement[]|null>(null),[reveal,setReveal]=useState(false);
 const decision=results?compareHypotheses(results,{relativeTolerance:tolerance}):null;
 function run(){
  if(busy||Platform.OS!=='web')return;
  setBusy(true);setError('');setResults(null);setReveal(false);
  setTimeout(()=>{try{const {truth,seeds}=materialHypothesisFixture(grid,kind);
   const measured=tissueVolume({steps:800,array:'polarized',spacing:4,sources:[0,1],contrast:truth});
   const first=seeds[0],second=seeds[1];if(!first||!second)throw Error('Saknade hypoteser');
   const a=refineMaterial(measured,first,{iterations:1});
   setTimeout(()=>{try{const b=refineMaterial(measured,second,{iterations:1});setResults([a,b]);}catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},20);
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');setBusy(false);}},20);
 }
 return <Screen title="Material & Ambiguity Lab" subtitle="ScanIt RF Research · exakt lokal differentiering">
 <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><AppButton label="Öppna Regional Inverse Lab" secondary onPress={()=>router.push('/vascular-regions')} /><Text style={styles.body}>Två fördefinierade geometriska hypoteser. En Gauss–Newton-uppdatering per mask skattar två materialparametrar med diskret riktningsderivata. Tränings- och valideringskällor använder åtskilda fysiska antennpar. Inga verkliga mätningar. Geometrin är inte fri.</Text>
 <View style={styles.row}>{kinds.map(k=><Pressable disabled={busy} key={k} style={[styles.chip,kind===k&&styles.active]} onPress={()=>{setKind(k);setResults(null);setReveal(false);setError('');}}><Text style={styles.body}>{labels[k]}</Text></Pressable>)}</View>
 {Platform.OS==='web'?<AppButton label={busy?'Beräknar…':'Kör syntetisk hypotesjämförelse'} onPress={run}/>:<Text style={styles.warn}>Den tunga jämförelsen är avsiktligt begränsad till webb/dator tills mobilprestanda har verifierats. CLI-test finns i projektet.</Text>}
 {!!error&&<Text style={styles.warn}>{error}</Text>}
 </Card>
 {results&&decision&&<Card><Text style={styles.heading}>Angiven relativ residualtolerans</Text><View style={styles.row}>{[.03,.12].map(v=><Pressable key={v} style={[styles.chip,tolerance===v&&styles.active]} onPress={()=>setTolerance(v)}><Text style={styles.body}>{100*v} %</Text></Pressable>)}</View>
 <Text style={styles.warn}>{decision.status==='ambiguous'?'Avstår: flera geometriska hypoteser ryms inom toleransen':decision.status==='conditional-candidate'?'Villkorad kandidat: '+(decision.candidateIndex===0?'X-mask':'Y-mask'):'Avstår: ingen hypotes inom toleransen'}</Text>
 <Text style={styles.body}>Toleransen är en antagen relativ residualnorm, inte en uppmätt brusnivå eller statistisk konfidensgräns. Kandidaten väljs på träning; valideringen kan avvisa men inte välja en ersättare.</Text>
 {results.map((r,i)=>{const a=r.history[0],b=r.history.at(-1),s=decision.scores[i];return <View key={i}><Text style={styles.heading}>{i===0?'X-mask':'Y-mask'}</Text>{a&&b?<><Text style={styles.body}>Δε∞ {a.de.toFixed(3)} → {b.de.toFixed(3)} · Δσ {a.ds.toFixed(4)} → {b.ds.toFixed(4)} S/m.</Text><Text style={styles.body}>Träningsresidual {s?.trainResidual==null?'—':(100*s.trainResidual).toFixed(2)+' %'} · valideringsresidual {s?.validationResidual==null?'—':(100*s.validationResidual).toFixed(2)+' %'}.</Text></>:<Text style={styles.body}>{r.reason}</Text>}</View>;})}
 <AppButton label={reveal?'Dölj facit':'Visa syntetiskt facit'} secondary onPress={()=>setReveal(v=>!v)}/>
 {reveal&&<Text style={styles.body}>{kind==='null'?'Ingen kontrast.':'Facit: '+labels[kind]+' mask; Δε∞=5, Δσ=0,3 S/m.'}</Text>}
 </Card>}
 <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Modellerna är fördefinierade och enhetliga. Resultaten gäller en begränsad positiv materialmodell, inte en komplett exakt Jacobian eller anatomisk avbildning. Den syntetiska residualtoleransen måste ersättas av en verifierad felbudget innan fysiska data kan tolkas.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'}});
