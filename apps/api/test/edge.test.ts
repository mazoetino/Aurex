import {test} from 'node:test';
import assert from 'node:assert/strict';
import edge from '../../../deploy/cloudflare/worker.mjs';
test('edge rejects missing, untrusted or cross-origin destinations',async()=>{
 const req=(origin='https://a.example')=>new Request('https://a.example/api/v1/tasks',{headers:{Authorization:'Bearer test',Origin:origin}});
 for(const AUREX_ORIGIN of [undefined,'http://a.onrender.com','https://a.onrender.com.evil.example'])
  assert.equal((await edge.fetch(req(),{AUREX_ORIGIN})).status,503);
 assert.equal((await edge.fetch(req('https://other.example'),{AUREX_ORIGIN:'https://aurex-test.onrender.com'})).status,403);
});
test('edge serves the client and refuses unrelated Render hosts',async()=>{
 const response=await edge.fetch(new Request('https://app.example/'),{ASSETS:{fetch:async(req:Request)=>new Response(new URL(req.url).pathname)}});
 assert.equal(await response.text(),'/index.html');
 assert.match(response.headers.get('Content-Security-Policy')!,/frame-ancestors 'none'/);
 const req=new Request('https://app.example/api/v1/tasks');
 assert.equal((await edge.fetch(req,{AUREX_ORIGIN:'https://other.onrender.com'})).status,503);
 assert.equal((await edge.fetch(req,{AUREX_ORIGIN:'https://aurex-test.onrender.com'})).status,401);
});
