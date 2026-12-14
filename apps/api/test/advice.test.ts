import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Fastify from 'fastify';
import {registerAccess} from '../src/access.js';
import {adviceProviders,registerAdvice} from '../src/ai/advice.js';
import {reasoning} from '../src/ai/free.js';

const env={AUREX_FREE_AI_ENABLED:'true',AUREX_ADVICE_ENABLED:'true',AUREX_FREE_ACCOUNTS_CONFIRMED:'true',
 GEMINI_API_KEY:'fixture',GEMINI_MODEL:'gemini-3.1-flash-lite',GROQ_API_KEY:'fixture',GROQ_MODEL:'openai/gpt-oss-20b'};
test('external advice requires approved models and explicit free account settings',()=>{
 assert.deepEqual(adviceProviders(env),['Gemini','Groq']);
 for(const key of ['AUREX_FREE_AI_ENABLED','AUREX_ADVICE_ENABLED','AUREX_FREE_ACCOUNTS_CONFIRMED','GEMINI_MODEL','GROQ_MODEL','OPENROUTER_API_KEY'])
  assert.deepEqual(adviceProviders({...env,[key]:'other'}),[]);
});
test('owner review only, one-use consent, fixed prompt, bounded fallback and expiry',async t=>{
 const app=Fastify(),token=randomUUID(),headers={authorization:'Bearer '+token};
 t.after(()=>app.close());
 let now=0;
 const attempts:string[]=[],sent:string[]=[];
 const ai=reasoning({geminiKey:'fixture',geminiModel:env.GEMINI_MODEL,groqKey:'fixture',groqModel:env.GROQ_MODEL},
 async provider=>{attempts.push(provider);return true},async(_,init)=>{
  const body=JSON.parse(String(init?.body));
  sent.push(body.contents?.[0].parts[0].text??body.messages[0].content);
  return body.contents?new Response(null,{status:429}):Response.json({choices:[{message:{content:'Review only'}}]});
 });
 registerAccess(app,token);
 registerAdvice(app,ai,adviceProviders(env),()=>now);
 const post=(path:string,payload:Record<string,unknown>,auth=headers)=>app.inject({method:'POST',url:'/api/v1/advice/'+path,headers:auth,payload});
 const topic='growth';
 const device=(await app.inject({method:'POST',url:'/api/v1/devices',headers})).json().token;
 assert.equal((await post('review',{topic},{authorization:'Bearer '+device})).statusCode,401);
 assert.equal((await post('review',{topic,message:'private'})).statusCode,400);
 assert.equal((await post('review',{topic:'private'})).statusCode,400);
 const {ticket,question}=(await post('review',{topic})).json();
 assert.equal((await post('send',{ticket,consent:false})).statusCode,403);
 assert.equal((await post('send',{ticket,consent:true,text:'private'})).statusCode,403);
 assert.deepEqual(sent,[]);
 const send=()=>post('send',{ticket,consent:true});
 assert.deepEqual((await Promise.all([send(),send()])).map(r=>r.statusCode).sort(),[200,403]);
 const next=(await post('review',{topic})).json();
 now=60000;
 assert.equal((await post('send',{ticket:next.ticket,consent:true})).statusCode,403);
 assert.deepEqual(sent,[question,question]);
 assert.deepEqual(attempts,['gemini','groq']);
});

import {conversation} from '../src/ai/conversation.js';
test('cloud chat is opt-in and filters secrets before either provider receives text',async()=>{
 const sent:string[]=[];
 const provider={async respond(messages:readonly {content:string}[]){sent.push(messages[0].content);return 'response'}};
 assert.equal(conversation(env,provider),undefined);
 const config={...env,AUREX_CLOUD_CHAT_ENABLED:'true',AUREX_TOKEN:'private-example-value'};
 assert.equal(conversation({...config,OPENROUTER_API_KEY:'other'},provider),undefined);
 const chat=conversation(config,provider)!;
 for(const text of ['my password is secret','p a s s w o r d = xyz','pass\u200bword is abc','ＰＡＳＳＷＯＲＤ: here','here is private-example-value','my api key is hidden','verification code 457889','pin 2026','Bearer abc','password=hunter2','use Tr0ub!eHere','https://x:y@test.invalid/path']){
  assert.match(await chat.reply(text),/kept/);
 }
 assert.equal(sent.length,0);
 assert.equal(await chat.reply('How can I improve my store in 2026?'),'response');
 assert.equal(sent.length,1);
 assert.ok(!sent[0].includes('private-example-value'));
 for(const message of ['Yes','Continue','Why?','Tino','1000','My budget is $1500.','Meet at 10:30','SupplyHub2026','How do I reset my password?','Explain token limits','How does login work?','Order 457889 now','ABC-12345678','https://example.org/2026/products']){
  assert.equal(await chat.reply(message),'response');
  assert.ok(sent.at(-1)?.endsWith(message));
 }
});
