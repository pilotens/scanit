import assert from 'node:assert/strict';
import { validateDataset,example } from '../src/vascular/rf-dataset.js';
const good=validateDataset(example);
assert.equal(good.ok,true);
assert.equal(good.summary.observations,3);
for(const value of [null,[],{...example,source:'human'},{...example,subject:'human'},{...example,frequenciesHz:[1e9,1e9]},{...example,geometry:{units:'mm',frame:'x',antennas:[null]}},{...example,pairs:'bad'},{...example,sweeps:{...example.sweeps,scan:{...example.sweeps.scan,calibrationId:'wrong'}}},{...example,sweeps:{...example.sweeps,scan:{...example.sweeps.scan,values:[[0,1]]}}}]){
 assert.equal(validateDataset(value).ok,false);
}
const zero=validateDataset({...example,sweeps:{...example.sweeps,repeat:{...example.sweeps.repeat,values:example.sweeps.reference.values}}});
assert.equal(zero.ok,true);assert.equal(zero.summary.deltaToRepeat,null);
console.log('PASS phantom RF schema checks, synthetic example only');

import {parseS2P,fromS2P} from '../src/vascular/touchstone.js';
const meta={source:example.source,subject:example.subject,geometry:example.geometry,calibration:example.calibration,timestamps:Object.fromEntries(Object.entries(example.sweeps).map(([k,v])=>[k,v.timestamp]))};
const ri='# GHz S RI R 50\n1 .1 .01 .2 .02 .3 .03 .4 .04\n';
const ma='# GHz S MA R 50\n1 .1 0 .2 90 .3 180 .4 -90\n';
const db='# MHz S DB R 50\n1000 -20 0 -20 90 -20 180 -20 -90\n';
assert.deepEqual(parseS2P(ri)[0].values[1],[.2,.02]);
assert.ok(Math.abs(parseS2P(ma)[0].values[1][1]-.2)<1e-12);
assert.ok(Math.abs(parseS2P(db)[0].values[1][1]-.1)<1e-12);
const converted=fromS2P(ri,ma,db,meta);
assert.equal(converted.pairs[1].tx,meta.geometry.antennas[0].id);
assert.equal(converted.pairs[1].rx,meta.geometry.antennas[1].id);
assert.equal(validateDataset(converted).ok,true);
assert.throws(()=>parseS2P(ri.replace('R 50','R 75')));
assert.throws(()=>parseS2P('[Version] 2.1\n'+ri));
assert.throws(()=>fromS2P(ri,ma.replace('\n1 ','\n2 '),db,meta));
console.log('PASS strict Touchstone 1.x fixture conversion');
