import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import type {VoiceProvider} from './provider.js';
import type {AIProvider} from '../ai/provider.js';
const digest=(s:string)=>createHash('sha256').update(s).digest();
const audioSchema=z.object({audio:z.string().min(4).max(6990508).regex(/^[A-Za-z0-9+/]+={0,2}$/),mimeType:z.enum(['audio/wav','audio/mpeg','audio/webm','audio/mp4'])}).strict();
export function registerVoice(app:FastifyInstance,config:{token:string;voice:VoiceProvider;ai:AIProvider;voiceName:string}){
 if(config.token.length<32)throw new Error('Token too short');
 let busy=false;
 app.register(async routes=>{
 routes.addHook('preHandler',async(req,res)=>{
 if(!timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+config.token)))return res.code(401).send({error:'Unauthorized'});
 });
 routes.post('/voice/chat',{bodyLimit:7100000},async(req,res)=>{
 const p=audioSchema.safeParse(req.body);
 if(!p.success)return res.code(400).send({error:'Invalid audio'});
 const audio=Buffer.from(p.data.audio,'base64');
 if(!audio.length||audio.length>5*1024*1024||audio.toString('base64')!==p.data.audio)return res.code(400).send({error:'Invalid audio encoding'});
 if(busy)return res.code(429).send({error:'Voice busy'});
 busy=true;
 try{
 const transcript=await config.voice.transcribe(audio,p.data.mimeType);
 if(transcript.length>4000)return res.code(400).send({error:'Transcript too long'});
 const reply=await config.ai.respond([{role:'user',content:'Answer conversationally and concisely for spoken playback. Do not claim to perform external actions. Request: '+transcript}]);
 const speech=await config.voice.synthesize(reply.slice(0,4000),config.voiceName);
 return {transcript,reply,audio:Buffer.from(speech.audio).toString('base64'),mimeType:speech.mimeType,syntheticVoice:true};
 }catch{return res.code(502).send({error:'Voice processing unavailable'});}
 finally{busy=false;}
 });
 },{prefix:'/api/v1'});
}
