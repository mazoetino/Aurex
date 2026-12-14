import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerAccess} from '../src/access.js';
test('authentication precedes JSON parsing and the owner quota resets',async t=>{
 const app=Fastify(),token='a'.repeat(32),url='/api/v1/test';
 t.after(()=>app.close());
 let now=0;
 registerAccess(app,token,()=>now);
 app.post(url,async()=>({ok:true}));
 const bad=await app.inject({url,method:'POST',headers:{'content-type':'application/json'},payload:'{'});
 assert.equal(bad.statusCode,401);
 assert.equal(bad.headers['cache-control'],'no-store');
 const request=()=>app.inject({url,method:'POST',headers:{authorization:'Bearer '+token}});
 for(let i=0;i<120;i++)assert.equal((await request()).statusCode,200);
 const limited=await request();
 assert.equal(limited.statusCode,429);
 assert.equal(limited.headers['retry-after'],'60');
 now=60000;
 assert.equal((await request()).statusCode,200);
});
test('companion token is scoped, expires, and can be revoked',async t=>{
 const app=Fastify(),token='b'.repeat(32);
 t.after(()=>app.close());
 let now=0;
 registerAccess(app,token,()=>now);
 app.get('/api/v1/tasks',async()=>({ok:true}));
 const url='/api/v1/devices',headers={authorization:'Bearer '+token};
 const issue=async()=>({authorization:'Bearer '+(await app.inject({url,method:'POST',headers})).json().token});
 const companion=await issue();
 const list=()=>app.inject({url:'/api/v1/tasks',headers:companion});
 assert.equal((await list()).statusCode,200);
 assert.equal((await app.inject({url,headers:companion})).statusCode,401);
 assert.equal((await app.inject({url,method:'POST',headers:companion})).statusCode,401);
 await app.inject({url,method:'DELETE',headers});
 assert.equal((await list()).statusCode,401);
 const expired=await issue();
 now+=3600001;
 assert.equal((await app.inject({url:'/api/v1/tasks',headers:expired})).statusCode,401);
});

test('a single session can be disconnected without revoking other companions',async t=>{
 const app=Fastify(),token='z'.repeat(32);
 t.after(()=>app.close());
 registerAccess(app,token);
 app.get('/api/v1/tasks',async()=>({tasks:[]}));
 const headers={authorization:'Bearer '+token};
 const issue=async()=> (await app.inject({url:'/api/v1/devices',method:'POST',headers})).json();
 const a=await issue(),b=await issue();
 const url='/api/v1/devices/'+a.id;
 const auth=(key:string)=>({authorization:'Bearer '+key});
 assert.equal((await app.inject({method:'DELETE',url,headers:auth(b.token)})).statusCode,401);
 assert.equal((await app.inject({method:'DELETE',url,headers})).statusCode,200);
 for(const [key,status] of [[a.token,401],[b.token,200]] as const)
  assert.equal((await app.inject({url:'/api/v1/tasks',headers:auth(key)})).statusCode,status);
});
