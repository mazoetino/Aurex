import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerPlayback} from '../src/voice/playback.js';
import {registerAccess} from '../src/access.js';
import {randomUUID} from 'node:crypto';
test('Piper accepts bounded owner speech and rejects invalid audio',async t=>{
 const app=Fastify(),token=randomUUID();
 t.after(()=>app.close());
 registerAccess(app,token);
 registerPlayback(app,{async synthesize(){return {audio:Buffer.from('bad'),mimeType:'audio/wav'}}});
 const post=(text:string,key=token)=>app.inject({method:'POST',url:'/api/v1/playback',headers:{authorization:'Bearer '+key},payload:{text}});
 assert.equal((await post('hello',randomUUID())).statusCode,401);
 assert.equal((await post('a'.repeat(451))).statusCode,400);
 assert.equal((await post('hello')).statusCode,503);
});
