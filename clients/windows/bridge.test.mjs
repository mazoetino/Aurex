import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {createBridge} from './bridge.mjs';
test('signed jobs, replay and deny-by-default',()=>{
 const secret='a'.repeat(32),run=createBridge(secret,()=>1000);
 const job={id:'one',expires:2000,operation:'system.info'};
 const sign=j=>createHmac('sha256',secret).update(JSON.stringify([j.id,j.expires,j.operation])).digest('hex');
 assert.throws(()=>run(job,'0'.repeat(64)));
 assert.ok(run(job,sign(job)).platform);
 assert.throws(()=>run(job,sign(job)));
 const bad={...job,id:'two',operation:'shell'};
 assert.throws(()=>run(bad,sign(bad)));
 const expired={...job,id:'three',expires:999};
 assert.throws(()=>run(expired,sign(expired)));
});
