import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const manifest=JSON.parse(readFileSync(new URL('../docs/vascular-release-gates.json',import.meta.url),'utf8'));
const geometry=process.argv.includes('--run-geometry'),json=process.argv.includes('--json');
if(manifest.schema!=='scanit.rf.release-gates.v1'||!Array.isArray(manifest.gates)||manifest.gates.length!==13||new Set(manifest.gates.map(g=>g.id)).size!==13)throw Error('Invalid release gate manifest');
const allowed=new Set(['test:vascular-geometry-acceptance','test:vascular-volume-acceptance','test:vascular-tissue-volume-acceptance','test:vascular-polarized-acceptance','test:vascular-shape-acceptance','test:vascular-connected-acceptance','test:vascular-adaptive-acceptance']);
const rows=manifest.gates.map(g=>{
 if(!['failed','incomplete','not-run','passed'].includes(g.status)||typeof g.evidence!=='string'||!g.evidence.trim())throw Error('Invalid gate');
 if(!geometry||!g.command)return {...g,execution:'not-run-in-this-command'};
 if(!allowed.has(g.command))throw Error('Unsupported acceptance command');
 const r=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['run',g.command],{encoding:'utf8',timeout:30*60*1000,maxBuffer:4*1024*1024,shell:process.platform==='win32'});
 return {...g,execution:r.status===0?'passed':r.error?'execution-error':'failed',exitCode:r.status,diagnostic:r.error?.message??null,output:((r.stdout??'')+'\n'+(r.stderr??'')).trim()};
});
// No automated authority to certify a physical or medical release.
const blockers=rows.filter(g=>g.status!=='passed'||(g.command&&g.execution!=='passed'));
const report={schema:manifest.schema,scope:manifest.scope,release:'BLOCKED',geometryExecuted:geometry,blockers:rows.filter(g=>blockers.includes(g)).map(g=>g.id),gates:rows,notice:'No automated physical/medical release authorization. Green regression CI is not evidence of anatomical accuracy.'};
if(json)console.log(JSON.stringify(report,null,2));else{
 console.log('RF RELEASE BLOCKED — '+report.scope);
 for(const g of rows)console.log(g.id+': '+g.status+' / '+g.execution+' — '+g.evidence);
 console.log('Explicit release blockers: '+report.blockers.length);
}
process.exitCode=1;
