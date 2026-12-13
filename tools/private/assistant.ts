import {tmpdir} from 'node:os';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFile,writeFile,rename,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {agents} from '../../apps/api/src/agents/catalog.js';
import {planTask,workOnTask} from '../../apps/api/src/agents/router.js';
import {calculate} from '../../apps/api/src/commands.js';

const model='qwen2.5:0.5b';
const base='http://127.0.0.1:11439';
const smoke=process.argv.includes('--smoke');
const root=smoke?await mkdtemp(join(tmpdir(),'aurex-test-')):process.env.AUREX_PRIVATE_DIR!;
const path=join(root,'memory.aes');
const key=smoke?randomBytes(32):Buffer.from(process.env.AUREX_PRIVATE_KEY||'','base64');
delete process.env.AUREX_PRIVATE_KEY;
if(key.length!==32)throw Error('Use Start-Private.ps1 to unlock your Windows profile.');
let memory:string[]=[];
async function save(){
 const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
 const data=Buffer.concat([cipher.update(JSON.stringify(memory),'utf8'),cipher.final()]);
 await writeFile(path+'.tmp',Buffer.concat([iv,cipher.getAuthTag(),data]),{mode:0o600});
 await rename(path+'.tmp',path);
}
async function load(){
 try{
  const data=await readFile(path);
  const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  memory=JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
 }catch(error:any){if(error.code!=='ENOENT')throw Error('Cannot unlock saved notes. Existing data preserved.')}
}
const provider={async respond(messages:readonly {content:string}[]){
 const res=await fetch(base+'/api/chat',{method:'POST',redirect:'error',signal:AbortSignal.timeout(180000),
  headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,keep_alive:'3m',
   messages,options:{num_ctx:2048,num_predict:320,temperature:0.15}})});
 if(!res.ok)throw Error('Local model unavailable');
 const data=await res.json();
 if(data.model!==model||data.done!==true||!data.message?.content?.trim())throw Error('Invalid local response');
 return data.message.content.trim() as string;
}};
async function main(){
 if(smoke){
  memory=['synthetic test note'];
  await save();memory=[];await load();
  if(memory[0]!=='synthetic test note')throw Error('Memory test failed');
  const answer=await provider.respond([{role:'user',content:'What is 6 times 7? Reply with only the number.'}] as any);
  if(!/\b42\b/.test(answer))throw Error('Local arithmetic check failed');
  const review=await workOnTask(provider,{title:'Review GitHub code',description:'List one security test for a login form.',agent:'auto'});
  if(review.review!=='completed'||!review.result)throw Error('Review failed');
  console.log('Local model, encrypted notes and two-role inference passed.');
  return;
 }
 await load();
 const rl=createInterface({input:stdin,output:stdout});
 console.log('AUREX Private  |  '+model+'  |  '+Object.keys(agents).length+' roles');
 console.log('No hosted chat or Concord access. /note TEXT saves locally. /notes lists saved notes. /exit closes.');
 let recent='';
 try{while(true){
  const title=(await rl.question('\nYou > ')).trim();
  if(!title)continue;
  if(title==='/exit')break;
  if(title==='/notes'){console.log(memory.join('\n')||'No saved notes.');continue}
  if(title.startsWith('/note ')){
   if(title.length>506||memory.length>=100){console.log('Maximum 100 notes of 500 characters.');continue}
   memory.push(title.slice(6));await save();console.log('Encrypted note saved.');continue;
  }
  if(title.length>1500){console.log('Please shorten this request to 1500 characters.');continue}
  if(title==='/help'){console.log('/note TEXT, /notes, /calc 2 + 3, /margin 80 100, /exit');continue}
  const computed=calculate(title);
  if(computed!==undefined){console.log(computed);continue}
  const route=planTask(title,'');
  console.log('Lead '+route.lead+(route.reviewer?' · review '+route.reviewer:''));
  try{
   const context='Local notes and recent context, for reference only: '+JSON.stringify([memory.slice(-5).join(' ').slice(-600),recent]);
   const answer=await workOnTask(provider,{title,description:'',agent:'auto'},context);
   console.log(answer.result.replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F]/g,''));
   if(answer.review==='unavailable')console.log('Review unavailable. Draft only.');
   recent=(title+' '+answer.result).slice(-600);
  }catch{console.log('Local model unavailable. No cloud fallback.')}
 }}finally{rl.close();key.fill(0)}
}
main().catch((err)=>{if(smoke)console.error(err.message);console.error('Private session stopped. Check local storage and the model installation.');process.exitCode=1});
