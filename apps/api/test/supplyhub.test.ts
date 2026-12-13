import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SupplyHubReader} from '../src/integrations/supplyhub.js';
test('SupplyHub health is read-only and rejects redirects',async()=>{
 let calls=0;
 const send:typeof fetch=async(input,init)=>{
 calls++;
 assert.equal(String(input),'https://supplyhub-api.onrender.com/');
 assert.equal(init?.method,'GET');
 assert.equal(init?.redirect,'error');
 assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer mock-token');
 assert.equal(init?.body,undefined);
 return new Response(null,{status:200});
 };
 const reader=new SupplyHubReader('https://supplyhub-api.onrender.com','mock-token',send);
 assert.deepEqual(await reader.health(),{reachable:true,status:200});
 assert.equal(calls,1);
});
test('SupplyHub rejects untrusted origins before transport',()=>{
 for(const url of ['http://supplyhub-api.onrender.com','https://supplyhub-api.onrender.com.evil.test','https://user@supplyhub-api.onrender.com','https://supplyhub-api.onrender.com:444']){
 assert.throws(()=>new SupplyHubReader(url,'mock-token'));
 }
});
test('SupplyHub reports upstream failure without retrying or writing',async()=>{
 let calls=0;
 const reader=new SupplyHubReader('https://supplyhub-api.onrender.com','mock-token',async()=>{calls++;return new Response(null,{status:503})});
 assert.deepEqual(await reader.health(),{reachable:false,status:503});
 assert.equal(calls,1);
});
