import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('offline terminal learns, recalls, corrects and forgets without network access',{timeout:15000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'private-cli-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const key=randomBytes(32).toString('base64');
 const hook=join(dir,'guard.cjs');
 await writeFile(hook,"global.fetch=()=>process.exit(42);require('node:net').Socket.prototype.connect=()=>process.exit(43)");
 const run=(lines,expected=0)=>new Promise((resolve,reject)=>{
  const proc=spawn(process.execPath,['--require',hook,'dist/private/private.mjs','--memory-only'],{
   env:{...process.env,AUREX_PRIVATE_DIR:dir,AUREX_PRIVATE_KEY:key,AUREX_PAIR:'x'.repeat(43)}
  });
  let out='',buffer='';
  proc.stdout.on('data',chunk=>{
   out+=chunk;buffer+=chunk;
   if(lines.length&&/You > |\[y\/N\] /.test(buffer)){buffer='';proc.stdin.write(lines.shift()+'\n')}
  });
  proc.on('error',reject);
  proc.on('close',code=>code===expected?resolve(out):reject(Error('Unexpected exit '+code)));
 });
 const first=await run(['/teach name = Example','hello','/note synthetic','/calc 6 * 7','/exit']);
 assert.match(first,/Private only/);
 assert.match(first,/, Example/);
 assert.match(first,/42/);
 const second=await run(['/notes','/teach name = Updated','y','who am I?','/unlearn name','y','/exit']);
 assert.match(second,/synthetic/);
 assert.match(second,/call you Updated/);
 assert.match(await run(['/recall name','/exit']),/No saved lesson/);
 const path=join(dir,'lessons.aes');
 const data=await readFile(path);data[15]^=1;
 await writeFile(path,data);
 await run([],1);
 assert.deepEqual(await readFile(path),data);
});
