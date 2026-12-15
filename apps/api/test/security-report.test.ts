import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {randomUUID} from 'node:crypto';
import {registerAccess} from '../src/access.js';

test('access report limits disclosure, detects repeated denials and expires buckets',async t=>{
 const app=Fastify(),key=randomUUID();
 t.after(()=>app.close());
 let now=60000;
 registerAccess(app,key,()=>now);
 const headers={authorization:'Bearer '+key};
 const device=(await app.inject({method:'POST',url:'/api/v1/devices',headers})).json().token;
 const report=(token=key)=>app.inject({url:'/api/v1/security/report',headers:{authorization:'Bearer '+token}});
 assert.equal((await report(device)).statusCode,401);
 for(let n=0;n<3;n++)assert.equal((await report('invalid-private')).statusCode,401);
 assert.equal((await report()).json().repeated,false);
 await report('invalid-private');
 const result=await report();
 assert.equal(result.headers['cache-control'],'no-store');
 assert.equal(result.json().denied,5);
 assert.equal(result.json().repeated,true);
 for(const secret of [device,key,'invalid-private'])assert.ok(!result.body.includes(secret));
 now+=60000;
 for(let n=0;n<120;n++)assert.equal((await report()).statusCode,200);
 assert.equal((await report()).statusCode,429);
 now+=60000;
 assert.equal((await report()).json().limited,1);
 now+=3600000;
 assert.deepEqual((await report()).json().recent,[]);
 assert.equal((await report()).json().repeated,false);
});

for(const automatic of [false,true])test('companion scope violations are isolated, revoke='+automatic,async t=>{
 const app=Fastify(),key=randomUUID();
 t.after(()=>app.close());
 let now=1000;
 registerAccess(app,key,()=>now,undefined,automatic);
 app.get('/api/v1/tasks',async()=>({tasks:[]}));
 const headers=(token:string)=>({authorization:'Bearer '+token});
 const issue=async()=>(await app.inject({method:'POST',url:'/api/v1/devices',headers:headers(key)})).json().token;
 const get=(token:string,path='security/report')=>app.inject({url:'/api/v1/'+path,headers:headers(token)});
 const a=await issue(),b=await issue();
 for(let i=0;i<3;i++)await get('unknown');
 assert.equal((await get(key)).json().lastScopeAlert,undefined);
 await get(a);
 now+=60000;
 for(const token of [a,b,a])assert.equal((await get(token)).statusCode,401);
 assert.equal((await get(key)).json().lastScopeAlert,undefined);
 assert.equal((await get(a)).statusCode,401);
 const report=(await get(key)).json();
 assert.equal(report.lastScopeAlert.revoked,automatic);
 assert.equal((await get(a,'tasks')).statusCode,automatic?401:200);
 assert.equal((await get(b,'tasks')).statusCode,200);
 const devices=(await get(key,'devices')).json().devices;
 assert.equal(devices.length,automatic?1:2);
 assert.equal(devices.filter((d:{flagged:boolean})=>d.flagged).length,automatic?0:1);
 assert.ok(!JSON.stringify(report).includes(a));
});

test('business review accepts only owner-provided aggregate counts',async t=>{
 const app=Fastify(),key=randomUUID();
 t.after(()=>app.close());
 registerAccess(app,key);
 const headers={authorization:'Bearer '+key};
 const device=(await app.inject({method:'POST',url:'/api/v1/devices',headers})).json().token;
 const post=(payload:object,token=key)=>app.inject({method:'POST',url:'/api/v1/security/business-review',headers:{authorization:'Bearer '+token},payload});
 const data={denied:8,privilegeChanges:1,backupFailures:2};
 assert.equal((await post(data,device)).statusCode,401);
 for(const extra of [{name:'private'},{denied:-1},{backupFailures:1.5},{denied:'5'}])
  assert.equal((await post({...data,...extra})).statusCode,400);
 assert.equal((await post(data)).json().checks.length,3);
 assert.match((await post({denied:0,privilegeChanges:0,backupFailures:0})).body,/unassessed/);
});
