import type {FastifyInstance} from 'fastify';
import type {VoiceProvider} from './provider.js';
import {z} from 'zod';
export function registerPlayback(app:FastifyInstance,speech:Pick<VoiceProvider,'synthesize'>){
 let busy=false;
 const input=z.object({text:z.string().trim().min(1).max(450)}).strict();
 app.post('/api/v1/playback',{bodyLimit:4096},async(req,res)=>{
  const data=input.safeParse(req.body);
  if(!data.success)return res.code(400).send({error:'Invalid speech text'});
  if(busy)return res.code(429).send({error:'Voice in use'});
  busy=true;
  try{
   const {audio}=await speech.synthesize(data.data.text.replace(/\s+/g,' '),'local');
   const wav=Buffer.from(audio);
   if(wav.length<=44||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw Error();
   return res.type('audio/wav').header('Cache-Control','no-store').send(wav);
  }catch{return res.code(503).send({error:'Voice unavailable'})}
  finally{busy=false}
 });
}
