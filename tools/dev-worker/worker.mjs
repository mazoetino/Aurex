import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { open, readFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const lock = resolve(root, '.aurex-worker.lock');
const runner = process.env.AUREX_RUNNER;
if (!runner) throw new Error('Set AUREX_RUNNER to an absolute path to a trusted development adapter.');
const { isAbsolute } = await import('node:path');
if (!isAbsolute(runner)) throw new Error('Runner must be an absolute path');
const handle = await open(lock, 'wx');
let stopping = false;
let child;
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{stopping=true;child?.kill();});
async function run(command,args,timeout=900000) {
 return new Promise((resolve,reject)=>{
  child=spawn(command,args,{cwd:root,stdio:'inherit',shell:false,windowsHide:true});
  const timer=setTimeout(()=>child?.kill(),timeout);
  child.once('error',e=>{clearTimeout(timer);child=undefined;reject(e);});
  child.once('close',code=>{clearTimeout(timer);child=undefined;resolve(code);});
 });
}
try {
 let failures=0;
 while(!stopping) {
  const plan=JSON.parse(await readFile(resolve(root,'tools/dev-worker/plan.json'),'utf8'));
  const job=plan.jobs.find(j=>j.status==='pending');
  if(!job) {console.log('No pending milestones');break;}
  console.log('Running',job.id);
  const result=await run(process.execPath,[runner,job.id]);
  if(stopping) break;
  if(result===0 && await run(process.execPath,['--test','tools/dev-worker/worker.test.mjs'])===0) {
   const updated=JSON.parse(await readFile(resolve(root,'tools/dev-worker/plan.json'),'utf8'));
   if(updated.jobs.find(j=>j.id===job.id)?.status==='verified') {failures=0;continue;}
  }
  if(++failures>=3) throw new Error('Milestone blocked after three attempts');
  await sleep(1000*2**failures);
 }
} finally {await handle.close();await unlink(lock);}
