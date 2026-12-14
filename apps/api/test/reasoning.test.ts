import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reasoning} from '../src/ai/free.js';
const opts={geminiKey:'test',geminiModel:'primary',groqKey:'backup',groqModel:'secondary'};
const input=[{role:'user' as const,content:'hello'}];
test('provider fallback reserves both calls and separates credentials',async()=>{
 const used:string[]=[];
 const ai=reasoning(opts,async k=>{used.push(k);return true},async(url,init)=>{
  const headers=new Headers(init?.headers);
  if(String(url).includes('googleapis')){
   assert.equal(headers.get('authorization'),null);
   return new Response(null,{status:429});
  }
  assert.equal(headers.get('x-goog-api-key'),null);
  return Response.json({choices:[{message:{content:'ok'}}]});
 });
 assert.equal(await ai.respond(input),'ok');
 assert.deepEqual(used,['gemini','groq']);
});
test('blocked responses and exhausted quota never cause extra network calls',async()=>{
 let calls=0;
 const send=async()=>{calls++;return Response.json({promptFeedback:{blockReason:'SAFETY'}})};
 await assert.rejects(reasoning(opts,async()=>true,send).respond(input),/blocked/);
 await assert.rejects(reasoning(opts,async()=>false,send).respond(input),/capacity/);
 assert.equal(calls,1);
});

test('OpenRouter works independently and requests only explicit free routes',async()=>{
 const used:string[]=[];
 const ai=reasoning({openrouterKey:'test',openrouterModel:'vendor/model:free'},async k=>{used.push(k);return true},async(url,init)=>{
  assert.equal(String(url),'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(new Headers(init?.headers).get('authorization'),'Bearer test');
  const body=JSON.parse(String(init?.body));
  assert.equal(body.model,'vendor/model:free');
  assert.deepEqual(body.provider,{allow_fallbacks:false,max_price:{prompt:0,completion:0}});
  return Response.json({choices:[{message:{content:'ok'}}]});
 });
 assert.equal(await ai.respond(input),'ok');
 assert.deepEqual(used,['openrouter']);
});
test('paid OpenRouter routes never reserve or send',async()=>{
 const ai=reasoning({openrouterKey:'test',openrouterModel:'vendor/model'},async()=>{throw Error('unexpected reservation')},async()=>{throw Error('unexpected request')});
 await assert.rejects(ai.respond(input),/capacity/);
});
test('Gemini diagnostic classifies without logging error content',async()=>{
 const labels:string[]=[];
 const ai=reasoning(opts,async()=>true,async()=>Response.json({error:{message:'API key not valid: private',status:'INVALID_ARGUMENT'}},{status:400}),(_,label)=>labels.push(label));
 await assert.rejects(ai.respond(input),/refused/);
 assert.deepEqual(labels,['credential']);
});
