import { readFile,writeFile } from 'node:fs/promises';
import { fromS2P } from '../src/vascular/touchstone.js';
const args=process.argv.slice(2);
if(args.length!==5)throw Error('Usage: node scripts/import-phantom-touchstone.mjs reference.s2p scan.s2p repeat.s2p metadata.json output.json');
const [ref,scan,repeat,metadata]=await Promise.all(args.slice(0,4).map(p=>readFile(p,'utf8')));
const dataset=fromS2P(ref,scan,repeat,JSON.parse(metadata));
await writeFile(args[4],JSON.stringify(dataset,null,2)+'\n',{flag:'wx'});
console.log('Wrote validated declared phantom dataset; no physical calibration verification or imaging.');
