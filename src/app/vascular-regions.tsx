import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet,Platform } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { tissueVolume } from '@/vascular/tissue-volume';
import { refineRegions,type RegionRefinement } from '@/vascular/refine-regions';
import { discoverAndRefine,evaluateRegionResult,type RegionDecision } from '@/vascular/region-pipeline';
import { regionFixture } from '@/vascular/region-fixture';
const modes=['uniform','separate','decoy','automatic'] as const;
const labels={uniform:'Gemensamma värden',separate:'Separata regioner',decoy:'Extra felregion',automatic:'Automatisk sökning'};
export default function RegionalInverseScreen(){
 const [mode,setMode]=useState<typeof modes[number]>('separate'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<{fit:RegionRefinement|null;decision:RegionDecision}|null>(null),[reveal,setReveal]=useState(false);
 function run(){
  if(busy||Platform.OS!=='web')return;
  setBusy(true);setError('');setResult(null);setReveal(false);
  setTimeout(()=>{try{
   const f=regionFixture(),opts={steps:800,array:'polarized' as const,spacing:4 as const};
   const measured=tissueVolume({...opts,sources:[0,1],contrast:f.truth});
   if(mode==='automatic'){
    const ref=tissueVolume({...opts,collect:true}),p=discoverAndRefine(ref,measured);setResult({fit:p.refinement,decision:p.decision});
   }else{
    const fit=refineRegions(measured,mode==='uniform'?f.uniform:mode==='decoy'?f.withDecoy:f.regions,{pruneThreshold:mode==='decoy'?.05:0});
    setResult({fit,decision:evaluateRegionResult(fit)});
   }
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},30);
 }
 const last=result?.fit?.history.at(-1);
 return <Screen title="Regional Inverse Lab" subtitle="ScanIt RF Research · syntetiska 3D-fantomer">
 <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><AppButton label="Öppna Adaptive Region Lab" secondary onPress={()=>router.push('/vascular-adaptive')} /><Text style={styles.body}>Jämför enhetliga och regionala materialparametrar, borttagning av en felaktig region samt automatisk sökning på rastret. Exakt lokal riktningsderivata, begränsad regionbas och separat valideringskälla.</Text>
 <View style={styles.row}>{modes.map(m=><Pressable disabled={busy} key={m} style={[styles.chip,mode===m&&styles.active]} onPress={()=>{setMode(m);setResult(null);setReveal(false);}}><Text style={styles.body}>{labels[m]}</Text></Pressable>)}</View>
 {Platform.OS==='web'?<AppButton label={busy?'Beräknar…':'Kör syntetiskt experiment'} onPress={run}/>:<Text style={styles.warn}>Beräkningen är begränsad till webb/dator tills mobilprestanda har verifierats.</Text>}
 {!!error&&<Text style={styles.warn}>{error}</Text>}</Card>
 {result&&<Card><Text style={styles.warn}>{result.decision.status==='conditional-support'?'Villkorat stöd för den begränsade modellen':result.decision.status==='validation-veto'?'Avstår: valideringen underkände modellen':'Avstår: '+result.decision.status}</Text>
 {last&&<Text style={styles.body}>Träning {(100*last.trainFit).toFixed(2)} % · validering {(100*last.validationFit).toFixed(2)} % förklarad signalenergi. Inte geometrisk träffsäkerhet.</Text>}
 {result.fit?.regions.map(r=><Text key={r.id} style={styles.body}>{r.id} · Δε∞ {r.de.toFixed(3)} · Δσ {r.ds.toFixed(4)} S/m</Text>)}
 {result.fit?.pruning?.accepted&&<Text style={styles.body}>Borttagna regioner: {result.fit.pruning.removed.join(', ')}</Text>}
 <Text style={styles.body}>Residualtolerans 12 % är ett antagande, inte en kalibrerad felbudget. En godkänd signalpassning verifierar inte anatomisk geometri.</Text>
 <AppButton label={reveal?'Dölj facit':'Visa syntetiskt facit'} secondary onPress={()=>setReveal(v=>!v)}/>
 {reveal&&<><Text style={styles.body}>Facit: A = 6 / 0,35 S/m, B = 2 / 0,08 S/m. Fyra kontrastvoxlar.</Text>{result.fit&&<Text style={styles.body}>Råa modellvoxlar: {result.fit.cells.map(p=>'('+[p.x,p.y,p.z].join(',')+')').join(' ')}</Text>}</>}
 </Card>}
 <Card><Text style={styles.warn}>Begränsningar</Text><Text style={styles.body}>Automatisk sökning kan missa svaga eller oregelbundna strukturer. Regionerna är begränsade till enstaka voxlar och grannpar. Ingen fullständig exakt volyminversion, fysisk mätning eller medicinsk validering.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},active:{backgroundColor:'#b3e4de'}});
