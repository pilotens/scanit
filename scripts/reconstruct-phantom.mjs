import { readFile,writeFile } from 'node:fs/promises';
import { calibratedImage } from '../src/vascular/calibrated-inverse.js';
const args=process.argv.slice(2);
if(args.length!==3)throw Error('Usage: node scripts/reconstruct-phantom.mjs scan.json library.json result.json');
const [scan,library]=await Promise.all(args.slice(0,2).map(p=>readFile(p,'utf8').then(JSON.parse)));
const result=calibratedImage(scan,library);
await writeFile(args[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({source:result.source,reason:result.reason,trainFit:result.trainFit,holdoutFit:result.holdoutFit}));
