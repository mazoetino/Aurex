import {execFile} from 'node:child_process';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import type {VoiceProvider} from './provider.js';

function run(program:string,args:string[],input=''){
 return new Promise<void>((resolve,reject)=>{
  const child=execFile(program,args,{timeout:90000,windowsHide:true,maxBuffer:1048576,
   env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:tmpdir(),TMP:tmpdir()}},
   err=>err?reject(Error('Local speech process failed')):resolve());
  child.stdin?.on('error',reject);
  child.stdin?.end(input);
 });
}
async function temporary<T>(work:(dir:string)=>Promise<T>){
 const dir=await mkdtemp(join(tmpdir(),'aurex-'));
 try{return await work(dir)}finally{await rm(dir,{recursive:true,force:true})}
}
export function localSpeech(whisperModel:string,piperModel:string,invoke=run):VoiceProvider{
 return {
  transcribe:(audio,mime)=>temporary(async dir=>{
   const format=new Map([['audio/webm','matroska'],['audio/mp4','mov'],['audio/wav','wav'],['audio/mpeg','mp3']]).get(mime);
   if(!format)throw Error('Unsupported audio');
   const source=join(dir,'input'),wav=join(dir,'speech.wav'),out=join(dir,'transcript');
   await writeFile(source,audio);
   await invoke('ffmpeg',['-nostdin','-loglevel','error','-protocol_whitelist','file','-f',format,'-i',source,'-t','60','-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',wav]);
   await invoke('whisper-cli',['-m',whisperModel,'-f',wav,'-otxt','-of',out]);
   const transcript=(await readFile(out+'.txt','utf8')).trim();
   if(!transcript)throw Error('Empty transcription');
   return transcript;
  }),
  synthesize:text=>temporary(async dir=>{
   const output=join(dir,'voice.wav');
   await invoke('piper',['--model',piperModel,'--output_file',output],text+'\n');
   return {audio:await readFile(output),mimeType:'audio/wav'};
  })
 };
}
