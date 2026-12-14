import { useState } from 'react';
import { router } from 'expo-router';
import { View,Text,Pressable,StyleSheet,TextInput } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { narrowSweep,type Shape } from '@/vascular/tissue-wave';
import { dispersiveSweep } from '@/vascular/dispersive-sweep';
import { nonlinearFit,calibrateBackground,assessContrast,type NonlinearResult,type BackgroundScore } from '@/vascular/nonlinear';
import { validateDataset,example,type DatasetValidation } from '@/vascular/rf-dataset';
const cases:{label:string;shapes:Shape[];fatMm?:number}[]=[
 {label:'A',shapes:[{x:-12,z:28,rx:6,rz:6,material:'blood'}]},
 {label:'B',shapes:[{x:12,z:64,rx:5,rz:5,material:'blood'}]},
 {label:'C',shapes:[{x:0,z:48,rx:12,rz:18,material:'heart'}]},
 {label:'D',shapes:[],fatMm:12},
 {label:'E',shapes:[]}
];
const rows=Array.from({length:16},(_,i)=>16+4*i);
const reasons={'weak-residual':'Avstår: svag signaldifferens','reference-mismatch':'Avstår: stor referensavvikelse','no-improvement':'Avstår: ingen förbättring','holdout-not-improved':'Avstår: undanhållna kanaler förbättrades inte','insufficient-fit':'Avstår: otillräcklig signalpassning','experimental-fit':'Experimentell signalpassning – inte verifierad struktur'};
const modes=['magnitude','de','ds'] as const;
const modeNames={magnitude:'Kombinerad kontrast',de:'Δ permittivitet',ds:'Δ konduktivitet'};
function color(v:number){const x=Math.max(0,Math.min(1,Math.abs(v)));return v<0?'rgb('+Math.round(15+55*x)+','+Math.round(25+130*x)+','+Math.round(45+205*x)+')':'rgb('+Math.round(15+235*x*x)+','+Math.round(25+185*x)+','+Math.round(45+50*x)+')';}
export default function NonlinearScreen(){
 const [selected,setSelected]=useState(0),[pulse,setPulse]=useState(false),[calibrate,setCalibrate]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState<typeof modes[number]>('magnitude'),[reveal,setReveal]=useState(false);
 const [result,setResult]=useState<{fit:NonlinearResult;truth:Shape|null;fatMm:number;chosen:number;background:BackgroundScore[]}|null>(null);
 const [raw,setRaw]=useState(''),[validation,setValidation]=useState<DatasetValidation|null>(null);
 function reset(){setResult(null);setReveal(false);setError('');}
 function run(){
  if(busy)return;const c=cases[selected];if(!c)return;
  reset();setBusy(true);
  setTimeout(()=>{try{
   const solver=pulse?dispersiveSweep:narrowSweep;
   const measured=solver({layout:'bounded',view:'perimeter',freqs:pulse?[.6,1,1.4]:[1,1.4],cycles:6,shapes:c.shapes,fatMm:c.fatMm??10});
   const background=calibrate?calibrateBackground(solver,measured):null;
   const chosen=background?.selected.fatMm??10;
   const fit=nonlinearFit(solver,measured,{iterations:3,referenceFatMm:chosen});
   setResult({fit,truth:c.shapes[0]??null,fatMm:c.fatMm??10,chosen,background:background?.scores??[]});
  }catch(e){setError(e instanceof Error?e.message:'Beräkningsfel');}finally{setBusy(false);}},50);
 }
 function validate(){
  try{if(raw.length>1500000)throw Error('JSON-filen är för stor för mobilgranskning.');setValidation(validateDataset(JSON.parse(raw)));}
  catch(e){setValidation({ok:false,errors:[e instanceof Error?e.message:'Ogiltig JSON']});}
 }
 const metrics=result?assessContrast(result.fit,result.truth):null;
 const max=result?Math.max(1e-12,...result.fit.state.map(p=>Math.hypot(p.de/10,p.ds/.4))):1;
 return <Screen title="ScanIt RF Research" subtitle="v0.8 · icke-linjär inversion och fantomdata">
  <Card><Text style={styles.warn}>FORSKNING – INGEN KROPPSSKANNING</Text>
   <AppButton label="Öppna Volume & Wave Lab" secondary onPress={()=>router.push('/vascular-volume')} />
   <AppButton label="Öppna Calibrated Phantom Lab" secondary onPress={()=>router.push('/vascular-calibrated')} />
   <Text style={styles.body}>Modellen uppdaterar okänd permittivitets- och konduktivitetskontrast med nya FDTD-körningar. Materialtyp och målposition används inte som indata till inversionsmotorn. Beräkningen är tung: använd helst dator. Inga medicinska slutsatser.</Text>
   <View style={styles.row}>{cases.map((c,i)=><Pressable disabled={busy} key={c.label} onPress={()=>{setSelected(i);reset();}} style={[styles.chip,selected===i&&styles.active]}><Text style={styles.chipText}>{c.label}</Text></Pressable>)}</View>
   <Pressable disabled={busy} onPress={()=>{setPulse(v=>!v);reset();}} style={[styles.chip,pulse&&styles.active]}><Text style={styles.chipText}>Vågmotor: {pulse?'Dispersiv puls (tyngre)':'Frekvensfryst'}</Text></Pressable>
   <Pressable disabled={busy} onPress={()=>{setCalibrate(v=>!v);reset();}} style={[styles.chip,calibrate&&styles.active]}><Text style={styles.chipText}>Bakgrundskalibrering: {calibrate?'på':'av'}</Text></Pressable>
   <AppButton label={busy?'Beräknar…':'Kör icke-linjär rekonstruktion'} onPress={run}/>
   {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {result&&<Card>
   <Text style={styles.warn}>{reasons[result.fit.reason]}</Text>
   <Text style={styles.body}>Referensens fettlager: {result.chosen} mm. Relativ initial signaldifferens: {(100*result.fit.residual).toFixed(2)} %. {result.fit.trainChannels} träningskanaler och {result.fit.holdoutChannels} undanhållna kanaler.</Text>
   {result.background.map(b=><Text key={b.fatMm} style={styles.body}>Bakgrund {b.fatMm} mm: träningsresidual {(100*b.train).toFixed(2)} %, undanhållen {(100*b.holdout).toFixed(2)} %.</Text>)}
   <Text style={styles.heading}>Relativt kvadratiskt signalfel</Text>
   {result.fit.history.map(h=><View key={h.iteration}><Text style={styles.body}>Iteration {h.iteration} · träning {(100*h.train).toFixed(1)} % · undanhållna {(100*h.holdout).toFixed(1)} %</Text><View style={styles.track}><View style={[styles.bar,{width:(100*Math.min(1,h.train))+'%' as `${number}%`}]}/></View></View>)}
   <View style={styles.row}>{modes.map(m=><Pressable key={m} onPress={()=>setMode(m)} style={[styles.chip,mode===m&&styles.active]}><Text style={styles.chipText}>{modeNames[m]}</Text></Pressable>)}</View>
   <Text style={styles.body}>Karta över modellkoefficienter, inte anatomi. x −36 till 36 mm; z 16 till 76 mm. Blå: negativ, gul: positiv; kombinerad karta är normaliserad.</Text>
   <View style={styles.map}>{rows.map(z=><View key={z} style={styles.mapRow}>{result.fit.state.filter(c=>c.z===z).map(c=><View key={c.x} style={[styles.pixel,{backgroundColor:color(mode==='de'?c.de/20:mode==='ds'?c.ds/.8:Math.hypot(c.de/10,c.ds/.4)/max)}]}/>)}</View>)}</View>
   <AppButton label={reveal?'Dölj facit':'Visa facit och geometriskt fel'} secondary onPress={()=>setReveal(v=>!v)}/>
   {reveal&&metrics&&<><Text style={styles.body}>Facit: {result.truth?result.truth.material+' ('+result.truth.x+', '+result.truth.z+')':'ingen inklusion'} · fettlager {result.fatMm} mm.</Text>
    {result.truth&&<Text style={styles.body}>Rått maximumfel: {metrics.centerError?.toFixed(1)} mm · geometrisk överlappning: {metrics.dice===null?'—':(100*metrics.dice).toFixed(1)+' %'}.</Text>}
    {!result.truth&&<Text style={styles.body}>{result.fit.accepted?'Felaktig kontrastpassning utan mål':'Spärren avstod från tolkning'}</Text>}
   </>}
  </Card>}
  <Card><Text style={styles.heading}>RF Phantom Data Inspector</Text>
   <Text style={styles.body}>Klistra in JSON enligt scanit.rf.phantom.v1. Endast deklarerade icke-mänskliga fantomdata. Ingen anslutning till fysisk skanner, ingen verifiering av faktisk kalibrering och ingen avbildning från importerade data. Innehållet stannar i denna vy.</Text>
   <AppButton label="Ladda syntetiskt exempel" secondary onPress={()=>{setRaw(JSON.stringify(example,null,2));setValidation(null);}}/>
   <TextInput style={styles.input} multiline value={raw} onChangeText={v=>{setRaw(v);setValidation(null);}} placeholder="RF JSON" autoCorrect={false} autoCapitalize="none" maxLength={1500000}/>
   <AppButton label="Validera data och signalrepetition" onPress={validate}/>
   {validation&&(validation.ok?<View><Text style={styles.heading}>Strukturvalidering passerad</Text><Text style={styles.body}>Källa (deklarerad): {validation.summary.source} · antenner {validation.summary.antennas} · observationer {validation.summary.observations} per svep.</Text><Text style={styles.body}>Differens-RMS {validation.summary.deltaRms.toExponential(3)} · referensrepetition-RMS {validation.summary.repeatRms.toExponential(3)} · kvot {validation.summary.deltaToRepeat?.toFixed(2)??'—'}.</Text>{validation.warnings.map((w,i)=><Text key={i} style={styles.warn}>{w}</Text>)}</View>:<View>{validation.errors.map((e,i)=><Text key={i} style={styles.warn}>{e}</Text>)}</View>)}
  </Card>
  <Card><Text style={styles.heading}>Begränsningar</Text><Text style={styles.body}>Signalpassning innebär inte att kontrastens form eller position är korrekt. Undanhållna kanaler kommer från samma simulering. Modellen är inte kliniskt validerad; ingen verklig organavbildning eller human mätning.</Text></Card>
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},heading:{fontSize:15,fontWeight:'700',color:'#142b37'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:'#b9c9d2',backgroundColor:'#edf2f7'},active:{backgroundColor:'#b3e4de',borderColor:'#14776f'},chipText:{color:'#142b37',fontWeight:'600'},map:{backgroundColor:'#0f192d',padding:2,marginVertical:8},mapRow:{flexDirection:'row'},pixel:{flex:1,aspectRatio:1},track:{height:6,backgroundColor:'#dbe3e7',borderRadius:3},bar:{height:6,backgroundColor:'#258c84',borderRadius:3},input:{minHeight:140,maxHeight:240,borderWidth:1,borderColor:'#aab9c5',borderRadius:8,padding:10,color:'#142b37',textAlignVertical:'top',fontSize:12}});
