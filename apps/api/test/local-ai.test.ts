import {test} from 'node:test';
import assert from 'node:assert/strict';
import {localReasoning} from '../src/ai/local.js';
test('local reasoning stays on loopback and bounds generation',async()=>{
 const mock:typeof fetch=async(url,init)=>{
 assert.equal(url,'http://127.0.0.1:11434/api/chat');
 assert.equal(init?.redirect,'error');
 assert.equal(JSON.parse(String(init?.body)).options.num_predict,512);
 return Response.json({message:{content:'offline answer'}});
 };
 assert.equal(await localReasoning('qwen:0.5b',mock).respond([{role:'user',content:'hello'}]),'offline answer');
 assert.throws(()=>localReasoning('https://example.com'));
 await assert.rejects(localReasoning('small',mock).respond([]));
});
