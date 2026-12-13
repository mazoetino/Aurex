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
 for(const n of [1,3])assert.equal((await request(path+'/chat',{message:'hello'})).json().reply,'turn '+n);
 assert.equal((await request(path+'/messages')).json().messages.length,4);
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
