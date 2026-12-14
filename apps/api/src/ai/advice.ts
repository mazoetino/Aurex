import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import type {AIProvider} from './provider.js';

const topics={
 procurement:'Give a small retailer five practical ways to compare wholesale suppliers without sharing customer information.',
 growth:'Propose three low-cost customer acquisition experiments for a small retail business and explain how to measure success.',
 inventory:'Explain how to calculate reorder points using fictional numbers and account for uncertain delivery times.',
 marketing:'Draft three short social media posts for a fictional grocery shop. Avoid invented prices or claims.',
 learning:'Design a seven-day beginner learning plan for business automation using free tools.'
};
const review=z.object({topic:z.enum(['procurement','growth','inventory','marketing','learning'])}).strict();
const send=z.object({ticket:z.string().uuid(),consent:z.literal(true)}).strict();

export function adviceProviders(env:NodeJS.ProcessEnv){
 if(env.AUREX_FREE_AI_ENABLED!=='true'||env.AUREX_ADVICE_ENABLED!=='true'||env.AUREX_FREE_ACCOUNTS_CONFIRMED!=='true'||env.OPENROUTER_API_KEY)return [];
 const names:string[]=[];
 if(env.GEMINI_API_KEY){
  if(env.GEMINI_MODEL!=='gemini-3.1-flash-lite')return [];
  names.push('Gemini');
 }
 if(env.GROQ_API_KEY){
  if(env.GROQ_MODEL!=='openai/gpt-oss-20b')return [];
  names.push('Groq');
 }
 return names;
}

export function registerAdvice(app:FastifyInstance,cloud:AIProvider|undefined,providers:string[],now=Date.now){
 if(!cloud||!providers.length)return;
 let pending:{ticket:string;question:string;expires:number}|undefined;
 let active=false;
 app.post('/api/v1/advice/review',{bodyLimit:256},async(req,res)=>{
  const parsed=review.safeParse(req.body);
  if(!parsed.success||Object.keys(req.query as object).length)return res.code(400).send({error:'Select a topic'});
  pending={ticket:randomUUID(),question:topics[parsed.data.topic],expires:now()+60000};
  return {...pending,providers};
 });
 app.post('/api/v1/advice/send',{bodyLimit:256},async(req,res)=>{
  const parsed=send.safeParse(req.body);
  if(!parsed.success||Object.keys(req.query as object).length||!pending||pending.ticket!==parsed.data.ticket||pending.expires<=now())
   return res.code(403).send({error:'Review again'});
  const {question}=pending;
  pending=undefined;
  if(active)return res.code(429).send({error:'Busy'});
  active=true;
  try{
   const answer=await cloud.respond([{role:'user',content:question}]);
   return {answer:answer.slice(0,8000)};
  }catch{return res.code(503).send({error:'Unavailable'})}
  finally{active=false}
 });
}
