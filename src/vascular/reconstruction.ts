// ScanIt Vascular: synthetic differential RF point-target model only.
// Homogeneous effective medium; no Maxwell solver, tissue or device model.
export type Target = { x: number; z: number };
export type RFObservation = { tx: number; rx: number; f: number; re: number; im: number };
export type Cell = Target & { score: number };

function kernel(x: number,z: number,tx: number,rx: number,f: number){
  const path=Math.hypot(x-tx,z)+Math.hypot(x-rx,z);
  const a=Math.exp(-0.012*path);
  const phase=-2*Math.PI*f*path/100;
  return {re:a*Math.cos(phase),im:a*Math.sin(phase)};
}
export function synth(target: Target | null,noise: number,seed: number): RFObservation[]{
  let state=seed>>>0;
  const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+0.5)/4294967296;};
  const normal=()=>Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand());
  const out=[];
  for(let tx=-54;tx<=54;tx+=12){
    for(const rx of [tx,tx+12]){
      if(rx>54)continue;
      for(let i=0;i<17;i++){
        const f=1+i*0.25;
        const k=target?kernel(target.x,target.z,tx,rx,f):{re:0,im:0};
        out.push({tx,rx,f,re:k.re+noise*normal(),im:k.im+noise*normal()});
      }
    }
  }
  return out;
}
export function reconstruct(obs: RFObservation[]){
  if(obs.length===0||obs.some(o=>![o.tx,o.rx,o.f,o.re,o.im].every(Number.isFinite)||o.f<1||o.f>5))throw new Error("Ogiltiga RF-data");
  const energy=obs.reduce((s,o)=>s+o.re*o.re+o.im*o.im,0);
  const cells: Cell[]=[];
  let peak={x:0,z:0,score:0};
  for(let z=6;z<=78;z+=3){
    for(let x=-48;x<=48;x+=3){
      let re=0,im=0,ke=0;
      for(const o of obs){
        const k=kernel(x,z,o.tx,o.rx,o.f);
        re+=o.re*k.re+o.im*k.im;
        im+=o.im*k.re-o.re*k.im;
        ke+=k.re*k.re+k.im*k.im;
      }
      const score=energy>1e-12?Math.min(1,Math.hypot(re,im)/Math.sqrt(energy*ke)):0;
      const cell={x,z,score};cells.push(cell);
      if(score>peak.score)peak=cell;
    }
  }
  return {cells,peak,localized:peak.score>=0.25,channels:obs.length};
}
