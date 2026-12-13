import {test} from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,access} from 'node:fs/promises';
import {localSpeech} from '../src/voice/local.js';
test('local speech keeps input out of arguments and cleans temporary files',async()=>{
 let temp='';
 const provider=localSpeech('model','voice',async(name,args,input)=>{
  if(name==='whisper-cli'){
   temp=args.at(-1)!+'.txt';
   await writeFile(temp,'hello');
  }
  if(name==='piper'){
   assert.equal(input,'hello\n');
   assert.ok(!args.includes('hello'));
   await writeFile(args.at(-1)!,'test');
  }
 });
 assert.equal(await provider.transcribe(Buffer.from('test'),'audio/webm'),'hello');
 await assert.rejects(access(temp));
 assert.equal((await provider.synthesize('hello','local')).mimeType,'audio/wav');
});
