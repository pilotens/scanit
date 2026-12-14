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
