import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {randomUUID} from 'node:crypto';
import {verifyWorkspace} from '../src/startup.js';
import {registerAccess} from '../src/access.js';

test('startup blocks a public task endpoint or an unavailable owner workspace',async t=>{
 const token=randomUUID();
 const open=Fastify(),locked=Fastify();
 t.after(async()=>{await open.close();await locked.close()});
 open.get('/api/v1/tasks',async()=>({tasks:[]}));
 await assert.rejects(verifyWorkspace(open,token),/Access control/);
 registerAccess(locked,token);
 locked.get('/api/v1/tasks',async()=>({tasks:[]}));
 locked.get('/api/v1/conversations',async(_,res)=>res.code(503).send({error:'unavailable'}));
 await assert.rejects(verifyWorkspace(locked,token),/failed for conversations/);
});

import {registerOperations} from '../src/operations.js';
test('readiness coalesces concurrent requests and errors do not disclose private values',async t=>{
 const app=Fastify();
 t.after(()=>app.close());
 let calls=0;
 registerOperations(app,async()=>{calls++;throw Error('sensitive')});
 app.get('/fault',async()=>{throw Error('sensitive')});
 const rows=await Promise.all(Array.from({length:10},()=>app.inject('/ready')));
 assert.equal(calls,1);
 assert.ok(rows.every(r=>r.statusCode===503&&r.body==='{"ready":false}'));
 const fault=await app.inject('/fault');
 assert.equal(fault.statusCode,500);
 assert.ok(!fault.body.includes('sensitive'));
});
