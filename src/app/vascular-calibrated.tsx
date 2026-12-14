import { useState } from 'react';
import { View,Text,TextInput,Pressable,StyleSheet } from 'react-native';
import { Screen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppButton } from '@/components/AppButton';
import { calibratedImage,calibrationFixture,type CalibratedResult } from '@/vascular/calibrated-inverse';
export default function CalibratedScreen(){
 const [raw,setRaw]=useState(''),[result,setResult]=useState<CalibratedResult|null>(null),[error,setError]=useState(''),[slice,setSlice]=useState(0);
 function evaluate(){
  setError('');setResult(null);
  try{if(raw.length>1500000)throw Error('Use desktop CLI for larger input');const p=JSON.parse(raw);const r=calibratedImage(p.scan,p.library);setResult(r);const peak=[...r.cells].sort((a,b)=>b.value-a.value)[0];setSlice(peak?.z??0);}catch(e){setError(e instanceof Error?e.message:'Ogiltig indata');}
 }
 function fixture(kind:'target'|'double'|'null'|'unknown'){setResult(null);setError('');try{const {scan,library}=calibrationFixture(kind),r=calibratedImage(scan,library);setRaw(JSON.stringify({scan,library}));setResult(r);const peak=[...r.cells].sort((a,b)=>b.value-a.value)[0];setSlice(peak?.z??0);}catch(e){setError(e instanceof Error?e.message:'Ogiltig indata');}}
 const slices=result?[...new Set(result.cells.map(p=>p.z))].sort((a,b)=>a-b):[];
 const cells=result?.cells.filter(p=>p.z===slice).map(p=>result.accepted?p:{...p,value:0,coefficient:0})??[];
 const xs=[...new Set(cells.map(p=>p.x))].sort((a,b)=>a-b),ys=[...new Set(cells.map(p=>p.y))].sort((a,b)=>a-b);
 const grid=xs.length*ys.length<=256;
 return <Screen title="ScanIt RF MVP" subtitle="Proof of Concept · kalibrerad fantomrekonstruktion">
  <Card><Text style={styles.warn}>FANTOMFORSKNING – INTE KROPPSAVBILDNING</Text><Text style={styles.body}>Importera ett fantomsvep och ett bibliotek av kända provpositioner med exakt samma frekvenser, kalibrering och geometri. Positiv gles inversion, separat kontroll på undanhållna observationer. Ingen verifiering av fysisk kalibrering eller mänsklig data.</Text>
  <View style={styles.row}>{(['target','double','null','unknown'] as const).map(k=><Pressable key={k} style={styles.chip} onPress={()=>fixture(k)}><Text style={styles.body}>{{target:'Ett mål',double:'Två mål',null:'Tom fantom',unknown:'Utanför bibliotek'}[k]}</Text></Pressable>)}</View>
  <TextInput multiline value={raw} onChangeText={v=>{setRaw(v);setResult(null);setError('');}} maxLength={1500000} style={styles.input} placeholder="JSON med scan och library" autoCorrect={false} autoCapitalize="none"/>
  <AppButton label="Validera och rekonstruera fantom" onPress={evaluate}/>
  {!!error&&<Text style={styles.warn}>{error}</Text>}
  </Card>
  {result&&<Card><Text style={styles.warn}>{result.accepted?'Experimentell passning – inte verifierad fysisk struktur':'Avstår: '+result.reason}</Text><Text style={styles.body}>Deklarerad datakälla: {result.source}. Provtyp: {result.probe}. Differens/repetitionskvot: {result.deltaToRepeat.toFixed(2)}.</Text><Text style={styles.body}>Träningspassning {(100*result.trainFit).toFixed(1)} % · undanhållna observationer {(100*result.holdoutFit).toFixed(1)} %. Inte träffsäkerhet.</Text>
  <View style={styles.row}>{slices.map(z=><Pressable key={z} style={styles.chip} onPress={()=>setSlice(z)}><Text style={styles.body}>{z} mm</Text></Pressable>)}</View>
  {grid&&<View style={styles.map}>{ys.map(y=><View key={y} style={styles.row}>{xs.map(x=>{const p=cells.find(c=>c.x===x&&c.y===y),v=p?.value??0;return <View key={x} style={[styles.pixel,{backgroundColor:p?'rgb('+Math.round(15+235*v)+','+Math.round(25+185*v)+','+Math.round(45+50*v)+')':'#101010'}]}/>;})}</View>)}</View>}
  <Text style={styles.body}>Relativ koefficientkarta vid z={slice} mm. Oregelbundna kalibreringspunkter visas med jämna bildrutor; koordinatlistan nedan är auktoritativ. Ingen interpolation eller fysisk upplösningsgaranti.</Text>
  {(result.accepted?[...result.cells].filter(p=>p.value>=.5).sort((a,b)=>b.value-a.value):[]).map((p,i)=><Text key={i} style={styles.body}>({p.x}, {p.y}, {p.z}) mm · {p.coefficient.toFixed(3)} relativa provkoefficienter</Text>)}
  <Text style={styles.body}>Modellens antaganden: additiva svar från samma provtyp. Stora eller okända kontraster kan ge missvisande passning. Syntetiska fixtures är algebraiska, inte uppmätta signaler.</Text>
  </Card>}
 </Screen>;
}
const styles=StyleSheet.create({warn:{fontSize:13,fontWeight:'800',color:'#9a3412'},body:{fontSize:13,lineHeight:20,color:'#475569'},row:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{padding:8,borderRadius:6,borderWidth:1,borderColor:'#b9c9d2'},input:{minHeight:100,maxHeight:170,borderWidth:1,borderColor:'#aab9c5',borderRadius:8,padding:8,color:'#142b37',fontSize:12,textAlignVertical:'top'},map:{backgroundColor:'#101d30',padding:4},pixel:{flex:1,aspectRatio:1}});
