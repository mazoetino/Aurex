import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerChat} from '../src/chat.js';
test('chat authentication and validation',async()=>{
 const app=Fastify(); const token='x'.repeat(32); let calls=0;
 registerChat(app,token,{async reply(message){calls++;return message;}});
 try{
 const request=(authorization:string,payload:object)=>app.inject({method:'POST',url:'/api/v1/chat',headers:{authorization},payload});
 assert.equal((await request('wrong',{message:'hello'})).statusCode,401);
 assert.equal((await request('Bearer '+token,{message:''})).statusCode,400);
 assert.equal(calls,0);
 const result=await request('Bearer '+token,{message:'hello'});
 assert.equal(result.statusCode,200);assert.deepEqual(result.json(),{reply:'hello'});assert.equal(calls,1);
 }finally{await app.close();}
});
test('missing token fails closed',async()=>{
 const app=Fastify();registerChat(app,undefined,undefined);
 try{assert.equal((await app.inject({method:'POST',url:'/api/v1/chat',payload:{message:'hello'}})).statusCode,401);}finally{await app.close();}
});
