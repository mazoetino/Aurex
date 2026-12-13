import type {AIProvider,Message} from './provider.js';
import {connectDatabase} from '../db/client.js';
import {auditEvents} from '../db/schema.js';
import {and,eq,gte,count,sql} from 'drizzle-orm';
import {z} from 'zod';
import type {FastifyInstance} from 'fastify';

type Provider='gemini'|'groq';
type Options={geminiKey:string;geminiModel:string;groqKey?:string;groqModel?:string};
export function reasoning(opts:Options,reserve:(provider:Provider)=>Promise<boolean>,send=fetch):AIProvider{
 return {async respond(messages:readonly Message[]){
  if(!messages.length||Buffer.byteLength(JSON.stringify(messages))>24000)throw Error('Context limit');
  for(const kind of ['gemini','groq'] as const){
   const primary=kind==='gemini';
   const key=primary?opts.geminiKey:opts.groqKey;
   const model=primary?opts.geminiModel:opts.groqModel;
   if(!key||!model||!await reserve(kind))continue;
   const url=primary?'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent':'https://api.groq.com/openai/v1/chat/completions';
   const body=primary?{contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:1024}}:{model,messages,max_tokens:1024};
   let response:Response;
   try{
    response=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
     headers:{'Content-Type':'application/json',[primary?'x-goog-api-key':'Authorization']:primary?key:'Bearer '+key},
     body:JSON.stringify(body)});
   }catch{continue}
   if(response.status===429||response.status>=500)continue;
   if(!response.ok)throw Error('Reasoning request refused');
   const data=await response.json();
   const result=primary?data.candidates?.[0]:data.choices?.[0];
   if(primary&&(data.promptFeedback?.blockReason||!['STOP','MAX_TOKENS'].includes(result?.finishReason)))throw Error('Generation blocked');
   const answer=primary?result.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text).join(''):result?.message?.content;
   if(typeof answer!=='string'||!answer.trim())throw Error('No answer');
   return answer;
  }
  throw Error('No available reasoning capacity');
 }};
}

export function configuredAI(app:FastifyInstance,env:NodeJS.ProcessEnv){
 if(env.AUREX_FREE_AI_ENABLED!=='true')return;
 const key=z.string().trim().min(1);
 const ownerId=z.string().uuid().parse(env.AUREX_OWNER_ID);
 const limit=z.coerce.number().int().min(1).max(100).default(10).parse(env.AUREX_AI_DAILY_LIMIT);
 const options={geminiKey:key.parse(env.GEMINI_API_KEY),geminiModel:key.parse(env.GEMINI_MODEL),
  groqKey:env.GROQ_API_KEY,groqModel:env.GROQ_MODEL};
 const {db,close}=connectDatabase(key.parse(env.DATABASE_URL));
 app.addHook('onClose',async()=>{await close()});
 const usage=()=>and(eq(auditEvents.ownerId,ownerId),eq(auditEvents.action,'ai.reserved'),gte(auditEvents.createdAt,sql`date_trunc('day', now(), 'UTC')`));
 app.get('/api/v1/usage',async()=>{
  const [row]=await db.select({used:count()}).from(auditEvents).where(usage());
  return {used:row.used,limit,suspended:row.used>=limit};
 });
 return reasoning(options,provider=>db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
  const [row]=await tx.select({used:count()}).from(auditEvents).where(usage());
  if(row.used>=limit)return false;
  await tx.insert(auditEvents).values({ownerId,action:'ai.reserved',details:{provider}});
  return true;
 }));
}
