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
