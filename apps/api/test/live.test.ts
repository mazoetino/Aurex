import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Fastify from 'fastify';
import {registerAccess} from '../src/access.js';
import {registerLive,describeFrame} from '../src/ai/live.js';
test('Live is owner scoped, checks every prior turn and requires explicit frame consent',async t=>{
 const app=Fastify(),key=randomUUID(),headers={authorization:'Bearer '+key};
 t.after(()=>app.close());
 registerAccess(app,key);
 const calls:string[]=[];
 registerLive(app,{async respond(messages){calls.push(JSON.stringify(messages));return 'ok'}},async jpeg=>{calls.push(jpeg);return 'scene'},{AUREX_TOKEN:key});
 const post=(payload:object,auth=headers)=>app.inject({method:'POST',url:'/api/v1/live',headers:auth,payload});
 const safe={question:'How do I compare suppliers?',answer:'Check the landed cost.'};
 const message='What should I check next?';
 const jpeg=Buffer.from([255,216,255,...Array(32).fill(1),255,217]).toString('base64');
 const device=(await app.inject({method:'POST',url:'/api/v1/devices',headers})).json().token;
 assert.equal((await post({jpeg,consent:true},{authorization:'Bearer '+device})).statusCode,401);
 for(const payload of [{jpeg},{jpeg,consent:false},{jpeg:'bad',consent:true},{message,history:Array(4).fill(safe)}])
  assert.equal((await post(payload)).statusCode,400);
 assert.equal((await post({message:key,history:[]})).statusCode,422);
 assert.equal(calls.length,0);
 assert.equal((await post({message,history:[safe,{...safe,question:'my password is red'},{...safe,answer:'Bearer private'}]})).statusCode,200);
 assert.match(calls[0],/landed cost/);
 assert.match(calls[0],/my password is red/);
 assert.ok(!calls[0].includes(key));
 assert.doesNotMatch(calls[0],/Bearer private/);
 assert.equal((await post({jpeg,consent:true})).json().reply,'scene');
 assert.equal(calls[1],jpeg);
});
test('frame adapter sends one JPEG only to Gemini and refuses blocked output',async()=>{
 await assert.rejects(describeFrame('fixture','model','sample',async(url,init)=>{
  assert.equal(new URL(String(url)).hostname,'generativelanguage.googleapis.com');
  assert.equal(init?.redirect,'error');
  assert.deepEqual(JSON.parse(String(init?.body)).contents[0].parts[1].inlineData,{mimeType:'image/jpeg',data:'sample'});
  return Response.json({promptFeedback:{blockReason:'SAFETY'}});
 }),/Unavailable/);
});
