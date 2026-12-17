// Deterministic development fixture; not a blind or physical experiment.
export function regionFixture(){
 const regions=[{id:'A',cells:[{x:-8,y:0,z:0},{x:-4,y:0,z:0}],de:2,ds:.1},{id:'B',cells:[{x:4,y:0,z:0},{x:8,y:0,z:0}],de:2,ds:.1}];
 const truth=regions.flatMap((r,i)=>r.cells.map(p=>({...p,de:i?2:6,ds:i?.08:.35})));
 const uniform=[{id:'uniform',cells:regions.flatMap(r=>r.cells),de:2,ds:.1}];
 const withDecoy=[...regions,{id:'decoy',cells:[{x:0,y:8,z:0},{x:0,y:12,z:0}],de:2,ds:.1}];
 return {regions,truth,uniform,withDecoy};
}
