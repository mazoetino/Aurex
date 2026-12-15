import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import Fastify from 'fastify';
import pg from 'pg';
import {registerVoice} from '../src/voice/routes.js';
import {registerMemory} from '../src/memory.js';
import {registerExecutor} from '../src/tasks/executor.js';
import {registerWorkspace} from '../src/workspace.js';

const token=randomUUID();
const headers={authorization:'Bearer '+token};
test('voice rejects unauthorized and invalid input before transcription and returns synthetic audio',async t=>{
 const app=Fastify();
 t.after(()=>app.close());
 let calls=0;
 registerVoice(app,{token,voiceName:'test',voice:{
  async transcribe(bytes){calls++;assert.equal(bytes.length,3);return 'hello'},
  async synthesize(text){assert.equal(text,'welcome');return {audio:Buffer.from('out'),mimeType:'audio/mpeg'}}
 },ai:{async respond(messages){assert.match(messages[0].content,/hello/);return 'welcome'}}});
 const url='/api/v1/voice/chat';
 const payload={audio:'YWJj',mimeType:'audio/webm'};
 assert.equal((await app.inject({url,method:'POST',payload})).statusCode,401);
 assert.equal((await app.inject({url,method:'POST',headers,payload:{...payload,audio:'!!!!'}})).statusCode,400);
 assert.equal(calls,0);
 const result=await app.inject({url,method:'POST',headers,payload});
 assert.deepEqual(result.json(),{transcript:'hello',reply:'welcome',audio:'b3V0',mimeType:'audio/mpeg',syntheticVoice:true});
 assert.equal(calls,1);
});

const databaseUrl=process.env.AUREX_TEST_DATABASE_URL;
test('Postgres stores history, isolates owners, runs a specialist and enforces daily quota',{skip:!databaseUrl,timeout:20000},async t=>{
 const db=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID(),other=randomUUID();
 const app=Fastify();
 t.after(async()=>{await app.close();await db.end()});
 await db.query("insert into users(id,name) values ($1,'test'),($2,'other')",[ownerId,other]);
 const foreign=(await db.query("insert into conversations(\"ownerId\",title) values ($1,'private') returning id",[other])).rows[0].id;
 const config={databaseUrl:databaseUrl!,ownerId,token};
 registerMemory(app,{...config,provider:{async respond(history){return 'turn '+history.length}}});
 registerWorkspace(app,config);
 registerExecutor(app,{...config,dailyLimit:1,provider:{async respond(history){
  assert.match(history[0].content,/Specialist: finance/);return 'analysis';
 }}});
 const request=(path:string,payload?:object)=>app.inject({headers,url:'/api/v1/'+path,method:payload?'POST':'GET',payload});
 assert.equal((await request('conversations/'+foreign+'/messages')).statusCode,404);
 const {conversation}= (await request('conversations',{title:'First'})).json();
 const path='conversations/'+conversation.id;
 assert.match((await request(path+'/chat',{message:'/note private reminder'})).json().reply,/saved/);
 assert.match((await request(path+'/chat',{message:'/notes'})).json().reply,/private reminder/);
 assert.equal((await request('conversations/'+foreign+'/chat',{message:'/notes'})).statusCode,404);
 for(const n of [1,3])assert.equal((await request(path+'/chat',{message:'hello'})).json().reply,'turn '+n);
 assert.equal((await request(path+'/messages')).json().messages.length,8);
 for(const title of ['budget','invoice'])assert.equal((await request('tasks',{title})).statusCode,201);
 for(let i=0;i<50;i++){
  if((await request('tasks')).json().tasks.some((x:any)=>x.status==='succeeded'))break;
  await sleep(200);
 }
 await sleep(1200);
 const {tasks}=(await request('tasks')).json();
 assert.deepEqual(tasks.map((x:any)=>x.status).sort(),['pending','succeeded']);
 assert.equal(tasks.find((x:any)=>x.status==='succeeded').payload.result,'analysis');
});

test('pause survives restart and expired claims are audited without retry',{skip:!databaseUrl,timeout:15000},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID();
 let calls=0;
 const start=async()=>{
  const app=Fastify();
  registerExecutor(app,{databaseUrl:databaseUrl!,ownerId,token,dailyLimit:5,provider:{
   async respond(){calls++;return 'done'}
  }});
  await app.ready();
  return app;
 };
 await pool.query("insert into users(id,name) values ($1,'test')",[ownerId]);
 let app=await start();
 t.after(async()=>{await app.close();await pool.end()});
 const command=(op:string)=>app.inject({url:'/api/v1/executor/'+op,method:'POST',headers});
 assert.equal((await command('pause')).statusCode,200);
 await app.close();
 await pool.query(`insert into tasks("ownerId",status,payload,"claimedAt") values
  ($1,'running','{"title":"interrupted"}',now()-interval '1 hour'),
  ($1,'pending','{"title":"waiting"}',null),
  ($1,'running','{"title":"busy"}',now())`,[ownerId]);
 app=await start();
 const statuses=async()=> (await pool.query('select status from tasks where "ownerId"=$1 order by status',[ownerId])).rows.map(x=>x.status);
 for(let i=0;i<40&&!(await statuses()).includes('failed');i++)await sleep(100);
 assert.deepEqual(await statuses(),['failed','pending','running']);
 assert.equal(calls,0);
 assert.equal((await command('resume')).statusCode,200);
 for(let i=0;i<40&&!(await statuses()).includes('succeeded');i++)await sleep(100);
 assert.deepEqual(await statuses(),['failed','running','succeeded']);
 assert.equal(calls,1);
 const audit=await pool.query(`select count(*) from audit_events where "ownerId"=$1 and action='task.interrupted'`,[ownerId]);
 assert.equal(audit.rows[0].count,'1');
});

test('without AI the worker runs due calculations only and audits the completed task',{skip:!databaseUrl,timeout:15000},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID(),app=Fastify();
 t.after(async()=>{await app.close();await pool.end()});
 await pool.query("insert into users(id,name) values ($1,'schedule')",[ownerId]);
 const config={databaseUrl:databaseUrl!,ownerId,token};
 registerWorkspace(app,config);
 registerExecutor(app,{...config,dailyLimit:10});
 const post=(title:string,runAt?:string)=>app.inject({method:'POST',url:'/api/v1/tasks',headers,payload:{title,runAt}});
 assert.equal((await post('/calc 1+2','tomorrow')).statusCode,400);
 await post('Review customer email');
 await post('/margin 4 5',new Date(Date.now()+3600000).toISOString());
 await post('/calc 6 * 7',new Date(Date.now()-60000).toISOString());
 for(let i=0;i<60;i++){
  const tasks=(await app.inject({url:'/api/v1/tasks',headers})).json().tasks;
  const done=tasks.find((x:any)=>x.status==='succeeded');
  if(done){
   assert.equal(done.payload.result,'42');
   assert.equal(tasks.filter((x:any)=>x.status==='pending').length,2);
   const rows=await pool.query(`select action from audit_events where "ownerId"=$1 and action='task.succeeded'`,[ownerId]);
   assert.equal(rows.rowCount,1);
   const due=Date.now()+1800;
   const future=(await post('/calc 5 + 3',new Date(due).toISOString())).json().task;
   for(let j=0;j<60;j++){
    const row=await pool.query('select status,payload from tasks where id=$1',[future.id]);
    if(row.rows[0].status==='succeeded'){
     assert.ok(Date.now()>=due);
     assert.equal(row.rows[0].payload.result,'8');
     return;
    }
    await sleep(100);
   }
   assert.fail('Scheduled calculation never woke up');
  }
  await sleep(100);
 }
 assert.fail('Due calculation did not run');
});

test('owner memory survives restart, isolates claims, guards revisions and expires',{skip:!databaseUrl},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID(),other=randomUUID();
 await pool.query("insert into users(id,name) values ($1,'A'),($2,'B')",[ownerId,other]);
 function start(id:string){
  const app=Fastify();
  registerMemory(app,{databaseUrl:databaseUrl!,ownerId:id,token});
  return app;
 }
 let app=start(ownerId);
 t.after(async()=>{await app.close();await pool.end()});
 const call=(path:string,payload:object)=>app.inject({url:'/api/v1/knowledge/'+path,method:'POST',headers,payload});
 const item={topic:'  Preferred   time ',content:'Morning',category:'personal',days:30,provenance:'observation',consent:true};
 assert.equal((await app.inject({url:'/api/v1/knowledge/save',method:'POST',payload:item})).statusCode,401);
 assert.equal((await call('save',{...item,consent:false})).statusCode,400);
 assert.equal((await call('save',{...item,provenance:'verified'})).statusCode,400);
 const {id,revision}=(await call('save',item)).json().entry;
 assert.equal((await call('save',{...item,topic:'preferred time'})).json().duplicate,true);
 assert.equal((await call('save',{...item,content:'Evening'})).statusCode,409);
 await app.close();app=start(other);
 assert.deepEqual((await call('search',{query:''})).json().entries,[]);
 assert.equal((await call('forget',{id,revision})).statusCode,409);
 await app.close();app=start(ownerId);
 assert.equal((await call('search',{query:'morning'})).json().entries[0].id,id);
 const updated=(await call('correct',{...item,id,revision,content:'Evening',provenance:'owner'})).json().entry;
 assert.equal(updated.provenance,'owner');
 assert.equal((await call('forget',{id,revision})).statusCode,409);
 assert.equal((await call('forget',{id,revision:updated.revision})).json().deleted,true);
 await call('save',{...item,category:'working'});
 await pool.query('update knowledge set "expiresAt"=now() where "ownerId"=$1',[ownerId]);
 assert.deepEqual((await call('search',{query:''})).json().entries,[]);
 assert.equal((await pool.query('select id from knowledge where "ownerId"=$1',[ownerId])).rowCount,0);
});

test('priority, request deduplication and prerequisite failure survive worker startup',{skip:!databaseUrl,timeout:20000},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID();
 await pool.query("insert into users(id,name) values ($1,'test')",[ownerId]);
 const app=Fastify(),config={ownerId,databaseUrl:databaseUrl!,token};
 registerWorkspace(app,config);
 const worker=Fastify();
 t.after(async()=>{await worker.close();await app.close();await pool.end()});
 const post=(payload:object)=>app.inject({headers,method:'POST',url:'/api/v1/tasks',payload});
 const item={title:'/calc 2 + 3',requestId:randomUUID(),priority:'low'};
 const [a,b]=await Promise.all([post(item),post(item)]);
 const parent=a.json().task.id;
 assert.equal(b.json().task.id,parent);
 assert.equal((await post({...item,title:'different'})).statusCode,409);
 assert.equal((await post({...item,requestId:randomUUID(),dependsOn:randomUUID()})).statusCode,409);
 const child=(await post({title:'/calc 3 + 4',priority:'high',dependsOn:parent})).json().task.id;
 const top=(await post({title:'/calc 8 + 1',priority:'high'})).json().task.id;
 const cancelled=(await post({title:'cancel this'})).json().task.id;
 const blocked=(await post({title:'/calc 7 + 7',dependsOn:cancelled})).json().task.id;
 await app.inject({headers,method:'POST',url:'/api/v1/tasks/'+cancelled+'/cancel',payload:{}});
 registerExecutor(worker,{...config,dailyLimit:3});
 await worker.ready();
 for(let i=0;i<80;i++){
  const rows=(await pool.query('select id,status from tasks where "ownerId"=$1 order by "claimedAt"',[ownerId])).rows;
  if(rows.filter(r=>r.status==='succeeded').length===3){
   assert.deepEqual(rows.slice(0,3).map(r=>r.id),[top,parent,child]);
   assert.equal(rows.find(r=>r.id===blocked).status,'failed');
   assert.equal((await post(item)).json().task.id,parent);
   return;
  }
  await sleep(120);
 }
 assert.fail('worker did not complete eligible tasks');
});

test('research jobs use the durable queue without leaking user prompts',{skip:!databaseUrl,timeout:12000},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID();
 await pool.query("insert into users(id,name) values ($1,'study')",[ownerId]);
 const app=Fastify(),config={ownerId,databaseUrl:databaseUrl!,token};
 registerWorkspace(app,config);
 let calls=0;
 registerExecutor(app,{...config,dailyLimit:2,researchFetch:async url=>{
  calls++;
  assert.ok(!String(url).includes('private'));
  return Response.json([{},[{indicator:{id:'IT.NET.USER.ZS'},date:'2024',countryiso3code:'ZWE',value:50}]]);
 }});
 t.after(async()=>{await app.close();await pool.end()});
 const post=()=>app.inject({headers,url:'/api/v1/tasks',method:'POST',payload:{title:'private',description:'private',study:'connectivity'}});
 const initial=await post();
 assert.equal(initial.statusCode,201);
 assert.ok(!initial.body.includes('private'));
 for(let i=0;i<60;i++){
  const result=(await app.inject({headers,url:'/api/v1/tasks'})).json().tasks[0];
  if(result.status==='succeeded'){
   assert.match(result.payload.result,/World Bank/);
   assert.equal((await post()).statusCode,409);
   assert.equal(calls,1);
   return;
  }
  await sleep(120);
 }
 assert.fail('No report');
});

import {configuredAI} from '../src/ai/free.js';
import {registerChat} from '../src/chat.js';
test('diagnostic attempts do not consume chat budget and chat returns a timed 429',{skip:!databaseUrl},async t=>{
 const db=new pg.Pool({connectionString:databaseUrl}),app=Fastify(),ownerId=randomUUID();
 t.after(async()=>{await app.close();await db.end()});
 await db.query("insert into users(id,name) values ($1,'quota')",[ownerId]);
 await db.query(`insert into audit_events("ownerId",action,details) select $1,'ai.reserved','{"check":"boot"}'::jsonb from generate_series(1,8)`,[ownerId]);
 let calls=0;
 const ai=configuredAI(app,{AUREX_FREE_AI_ENABLED:'true',AUREX_OWNER_ID:ownerId,DATABASE_URL:databaseUrl,AUREX_AI_DAILY_LIMIT:'1',GROQ_API_KEY:'fixture',GROQ_MODEL:'test'},async()=>{
  calls++;
  return Response.json({choices:[{message:{content:'ok'}}]});
 })!;
 registerChat(app,token,{reply:message=>ai.respond([{role:'user',content:message}])});
 await assert.rejects(ai.diagnostic.respond([{role:'user',content:'test'}]));
 const post=()=>app.inject({method:'POST',url:'/api/v1/chat',headers,payload:{message:'hello there'}});
 const responses=await Promise.all([post(),post()]);
 assert.equal(responses.filter(r=>r.statusCode===200).length,1);
 const denied=await post();
 assert.equal(denied.statusCode,429);
 assert.ok(Number(denied.headers['retry-after'])>0);
 assert.match(denied.json().resetAt,/T00:00:00.000Z$/);
 const usage=(await app.inject({url:'/api/v1/usage'})).json();
 assert.equal(usage.used,1);
 assert.equal(usage.suspended,true);
 assert.equal(usage.resetAt,denied.json().resetAt);
 assert.equal(calls,1);
});

test('review reminder deduplicates, strips private input and runs without AI',{skip:!databaseUrl,timeout:15000},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const ownerId=randomUUID(),app=Fastify(),config={ownerId,databaseUrl:databaseUrl!,token};
 await pool.query("insert into users(id,name) values ($1,'review')",[ownerId]);
 registerWorkspace(app,config);
 t.after(async()=>{await app.close();await pool.end()});
 const payload={title:'/calc 1 + 1',description:'private detail',followUp:'review',requestId:randomUUID(),runAt:new Date(Date.now()+1500).toISOString()};
 const post=(body:object)=>app.inject({headers,url:'/api/v1/tasks',method:'POST',payload:body});
 registerExecutor(app,{...config,dailyLimit:2});
 assert.equal((await post({...payload,runAt:undefined})).statusCode,400);
 assert.equal((await post({...payload,study:'connectivity'})).statusCode,400);
 const first=await post(payload);
 assert.equal(first.statusCode,201);
 assert.doesNotMatch(first.body,/private detail|calc/);
 assert.equal((await post(payload)).json().task.id,first.json().task.id);
 assert.equal((await post({...payload,requestId:randomUUID()})).statusCode,409);
 for(let i=0;i<80;i++){
  const {tasks}= (await app.inject({headers,url:'/api/v1/tasks'})).json();
  assert.equal(tasks.length,1);
  if(tasks[0].status==='succeeded'){
   assert.ok(Date.parse(tasks[0].payload.completedAt)>=Date.parse(payload.runAt));
   assert.match(tasks[0].payload.result,/My memory/);
   return;
  }
  await sleep(120);
 }
 assert.fail('Review reminder did not complete');
});

import {guardian} from '../src/guardian.js';
test('Guardian isolates owners, excludes unrelated audit details and retains only threshold events in the report',{skip:!databaseUrl},async t=>{
 const pool=new pg.Pool({connectionString:databaseUrl});
 const first=randomUUID(),second=randomUUID(),app=Fastify();
 t.after(async()=>{await app.close();await pool.end()});
 for(const id of [first,second])await pool.query("insert into users(id,name) values ($1,'guardian')",[id]);
 const a=guardian(app,databaseUrl!,first),b=guardian(app,databaseUrl!,second);
 await pool.query(`insert into audit_events("ownerId",action,details) values ($1,'task.created','{"internal":"private"}')`,[first]);
 a.record('limited');
 const history=await a.history();
 assert.equal(history.available,true);
 assert.equal(history.missed,0);
 assert.deepEqual(history.events.map(x=>x.action),['guardian.limited']);
 assert.deepEqual(Object.keys(history.events[0]).sort(),['action','at']);
 assert.deepEqual((await b.history()).events,[]);
});
