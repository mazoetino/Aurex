import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bridge,notesFor} from '../../../tools/private/bridge.js';
import {randomBytes} from 'node:crypto';
test('outbound bridge sends only confirmed question and stops after revocation',async()=>{
 const token=randomBytes(32).toString('base64url'),seen:string[]=[];
 const b=bridge(token,async(url,init)=>{
  assert.equal(url,'https://aurex-assistant.onrender.com/api/v1/chat');
  assert.equal(init?.redirect,'error');
  assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer '+token);
  seen.push(String(init?.body));
  return seen.length===1?Response.json({reply:'42'}):new Response(null,{status:401});
 });
 const yes=async()=>true;
 const question='What is six times seven?';
 await b.ask(question,async()=>false);
 await assert.rejects(b.ask('/tasks',yes));
 await assert.rejects(b.ask(token,yes));
 assert.equal(seen.length,0);
 assert.equal(await b.ask(question,yes),'42');
 assert.deepEqual(seen,[JSON.stringify({message:question})]);
 await assert.rejects(b.ask(question,yes),/revoked/);
 await assert.rejects(b.ask(question,yes),/off/);
 assert.equal(seen.length,2);
});
test('disconnect cancels pending consent and notes retrieval prioritizes relevance',async()=>{
 const b=bridge(randomBytes(32).toString('base64url'),async()=>{throw Error('unexpected')});
 await assert.rejects(b.ask('test question',async()=>{b.disconnect();return true}),/off/);
 assert.equal(notesFor('shipping cost',['shipping cost includes fuel','fruit','flowers','books'])[0],'shipping cost includes fuel');
});
