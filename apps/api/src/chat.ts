import {DailyChatLimit} from './ai/free.js';
import {calculate} from './commands.js';
import {hasDeviceAccess} from './access.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
export interface ChatProvider { reply(message:string):Promise<string> }
export function openAIProvider(key:string,model:string):ChatProvider {
 return {async reply(message){
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,input:message,store:false,max_output_tokens:1024}),signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw new Error('Provider unavailable');
  const data=await response.json() as {output?:{content?:{type:string,text?:string}[]}[]};
  const answer=data.output?.flatMap(x=>x.content??[]).filter(x=>x.type==='output_text').map(x=>x.text??'').join('');
  if(!answer) throw new Error('Empty provider response');
  return answer;
 }};
}
const digest=(s:string)=>createHash('sha256').update(s).digest();
export function registerChat(app:FastifyInstance,token:string|undefined,provider:ChatProvider|undefined){
 if(token && token.length<32) throw new Error('AUREX_TOKEN must contain at least 32 characters');
 let active=false;
 app.post('/api/v1/chat',{bodyLimit:16384},async(req,res)=>{
  if(!token || !hasDeviceAccess(req)&& !timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+token))) return res.code(401).send({error:'Unauthorized'});
  const parsed=z.object({message:z.string().trim().min(1).max(4000)}).strict().safeParse(req.body);
  if(!parsed.success) return res.code(400).send({error:'Invalid message'});
  const sessionKey=req.headers.authorization?.slice(7);
  if(sessionKey&&parsed.data.message.includes(sessionKey))return res.code(422).send({error:'Remove the AUREX session key.'});
  if(parsed.data.message.startsWith('/'))return {reply:calculate(parsed.data.message)??'Use /calc or /margin. Notes require a web conversation.'};
  if(!provider) return res.code(503).send({error:'Provider not configured'});
  if(active) return res.code(429).send({error:'Chat busy'});
  active=true;
  try{return {reply:await provider.reply(parsed.data.message)};}
  catch(error){
   if(error instanceof DailyChatLimit){
    const now=new Date(),reset=new Date(now);
    reset.setUTCHours(24,0,0,0);
    return res.code(429).header('Retry-After',Math.ceil((+reset-+now)/1000)).send({error:'Daily chat limit',resetAt:reset.toISOString()});
   }
   return res.code(503).send({error:'Provider unavailable'});
  }
  finally{active=false;}
 });
}
