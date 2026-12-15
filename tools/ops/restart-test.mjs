import {strict as assert} from 'node:assert';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
if(process.env.CI!=='true'||!process.env.AUREX_TOKEN)throw Error('CI fixture required');
const base='http://127.0.0.1:4000';
async function call(path,body,token=process.env.AUREX_TOKEN,expected=200){
 const res=await fetch(base+'/api/v1/'+path,{
  method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(4000),
  headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},
  body:JSON.stringify(body)
 });
 assert.equal(res.status,expected);
 return res.json();
}
for(let i=0;i<10;i++)await call('security/report',undefined,randomUUID(),401);
const before=(await call('security/report')).history;
assert.ok(before.available&&before.events.some(e=>e.action==='guardian.denied'));
const {token}=await call('devices',{},undefined,201);
await call('tasks',undefined,token);
const payload={title:'/calc 7 * 9',requestId:randomUUID(),runAt:new Date(Date.now()+8000).toISOString()};
const {task}=await call('tasks',payload,undefined,201);
const docker=(...args)=>execFileSync('docker',args,{stdio:'ignore',timeout:30000});
docker('stop','-t','15','aurex');
await delay(Math.max(0,Date.parse(payload.runAt)-Date.now()+300));
docker('start','aurex');
let ready=false;
for(let i=0;i<50;i++){
 try{ready=(await (await fetch(base+'/ready',{signal:AbortSignal.timeout(2000)})).json()).ready===true}catch{}
 if(ready)break;
 await delay(300);
}
assert.ok(ready);
const after=await call('security/report');
assert.equal(after.denied,0);
assert.ok(after.history.events.some(e=>e.action==='guardian.denied'));
console.log('Verified Guardian history retained after restart');
await call('tasks',undefined,token,401);
let complete=false;
for(let i=0;i<40;i++){
 const {tasks}=await call('tasks');
 const matches=tasks.filter(row=>row.id===task.id);
 assert.equal(matches.length,1);
 if(matches[0].status==='succeeded'){
  assert.equal(matches[0].payload.result,'63');
  complete=true;
  break;
 }
 await delay(300);
}
assert.ok(complete);
const replay=await call('tasks',payload,undefined,201);
assert.equal(replay.task.id,task.id);
assert.equal(replay.task.status,'succeeded');
console.log('Verified overdue execution after restart, companion invalidation and replay deduplication');
