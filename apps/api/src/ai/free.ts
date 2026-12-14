import type {AIProvider,Message} from './provider.js';
import {connectDatabase} from '../db/client.js';
import {auditEvents} from '../db/schema.js';
import {and,eq,gte,count,sql} from 'drizzle-orm';
import {z} from 'zod';
import type {FastifyInstance} from 'fastify';

type Provider='gemini'|'groq'|'openrouter';
type Options={geminiKey?:string;geminiModel?:string;groqKey?:string;groqModel?:string;openrouterKey?:string;openrouterModel?:string};
export function reasoning(opts:Options,reserve:(provider:Provider)=>Promise<boolean>,send=fetch,status?:(code:number,reason:string)=>void):AIProvider{
 return {async respond(messages:readonly Message[]){
  if(!messages.length||Buffer.byteLength(JSON.stringify(messages))>24000)throw Error('Context limit');
  for(const kind of ['gemini','groq','openrouter'] as const){
   const primary=kind==='gemini';
   const key=primary?opts.geminiKey:kind==='groq'?opts.groqKey:opts.openrouterKey;
   const model=primary?opts.geminiModel:kind==='groq'?opts.groqModel:opts.openrouterModel;
   if(kind==='openrouter' && (!model || !/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/.test(model)))continue;
   if(!key||!model||!await reserve(kind))continue;
   const url=primary?'https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent':kind==='groq'?'https://api.groq.com/openai/v1/chat/completions':'https://openrouter.ai/api/v1/chat/completions';
   const body=primary?{contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:1024}}:{model,messages,max_tokens:1024,...(kind==='openrouter'?{provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0}}}:{})};
   let response:Response;
   try{
    response=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
     headers:{'Content-Type':'application/json',[primary?'x-goog-api-key':'Authorization']:primary?key:'Bearer '+key},
     body:JSON.stringify(body)});
   }catch{continue}
   if(status){
    let reason='unknown';
    if(primary&&!response.ok){
     const body=await response.clone().json().catch(()=>null);
     const error=body?.error;
     if(Array.isArray(error?.details)&&error.details.some((d:{reason?:string})=>d?.reason==='API_KEY_INVALID'))reason='invalid-key';
     else if(/expired/i.test(String(error?.message)))reason='expired';
     else if(/location/i.test(String(error?.message)))reason='location';
     else if(/api key|api_key|authentication credential|access token/i.test(String(error?.message)))reason='credential';
     else if(/not supported|unsupported/i.test(String(error?.message)))reason='unsupported';
     else if(/model/i.test(String(error?.message)))reason='model';
     else if(/contents|parts|generation.config|payload|field/i.test(String(error?.message)))reason='body';
     else if(error?.status==='INVALID_ARGUMENT')reason='invalid-argument';
    }
    status(response.status,reason);
   }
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

export class DailyChatLimit extends Error {}
export function configuredAI(app:FastifyInstance,env:NodeJS.ProcessEnv,send=fetch){
 if(env.AUREX_FREE_AI_ENABLED!=='true')return;
 const key=z.string().trim().min(1);
 const ownerId=z.string().uuid().parse(env.AUREX_OWNER_ID);
 const limit=z.coerce.number().int().min(1).max(100).default(10).parse(env.AUREX_AI_DAILY_LIMIT);
 const options={geminiKey:env.GEMINI_API_KEY,geminiModel:env.GEMINI_MODEL,
  groqKey:env.GROQ_API_KEY,groqModel:env.GROQ_MODEL,openrouterKey:env.OPENROUTER_API_KEY,openrouterModel:env.OPENROUTER_MODEL};
 if(!((options.geminiKey&&options.geminiModel)||(options.groqKey&&options.groqModel)||(options.openrouterKey&&options.openrouterModel&&/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/.test(options.openrouterModel))))throw Error('No free reasoning provider configured');
 const {db,close}=connectDatabase(key.parse(env.DATABASE_URL));
 app.addHook('onClose',async()=>{await close()});
 const usage=(diagnostic=false)=>and(diagnostic?sql`${auditEvents.details}->>'check' IS NOT NULL`:sql`${auditEvents.details}->>'check' IS NULL`,eq(auditEvents.ownerId,ownerId),eq(auditEvents.action,'ai.reserved'),gte(auditEvents.createdAt,sql`date_trunc('day', now(), 'UTC')`));
 app.get('/api/v1/usage',async()=>{
  const [row]=await db.select({used:count()}).from(auditEvents).where(usage());
  return {used:row.used,limit,suspended:row.used>=limit,resetAt:new Date((Math.floor(Date.now()/86400000)+1)*86400000).toISOString()};
 });
 const reserve=(provider:Provider,check?:string,diagnostic=!!check)=>db.transaction(async tx=>{
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
  const [row]=await tx.select({used:count()}).from(auditEvents).where(usage(diagnostic));
  if(diagnostic&&row.used>=3)return false;
  if(!diagnostic&&row.used>=limit)throw new DailyChatLimit();
  if(check){
   const previous=await tx.select({id:auditEvents.id}).from(auditEvents).where(and(
    eq(auditEvents.ownerId,ownerId),eq(auditEvents.action,'ai.reserved'),
    sql`${auditEvents.details}->>'check' = ${check}`)).limit(1);
   if(previous.length)return false;
  }
  await tx.insert(auditEvents).values({ownerId,action:'ai.reserved',details:diagnostic?{provider,check:check??'manual'}:{provider}});
  return true;
 });
 return {
  ...reasoning(options,reserve,send),
  reserveFrame:()=>reserve('gemini'),
  diagnostic:reasoning(options,kind=>reserve(kind,undefined,true),send),
  async verify(run:string){
   if(!/^[a-f0-9]{16}$/.test(run))return;
   for(const provider of ['gemini','groq'] as const){
    if(env.AUREX_CHECK_PROVIDER && env.AUREX_CHECK_PROVIDER!==provider)continue;
    const config=provider==='gemini'?{geminiKey:options.geminiKey,geminiModel:options.geminiModel}:{groqKey:options.groqKey,groqModel:options.groqModel};
    let reason="unknown",code=0,passed=false,attempted=false;
    try{
     if(provider==='gemini'&&options.geminiKey&&options.geminiModel&&await reserve(provider,run+'-metadata')){
      const lookup=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(options.geminiModel),{
       redirect:'error',signal:AbortSignal.timeout(15000),headers:{'x-goog-api-key':options.geminiKey}
      }).catch(()=>null);
      app.log.info('Gemini model lookup HTTP '+(lookup?.status??0));
      await lookup?.body?.cancel();
     }
     const client=reasoning(config,async kind=>{
      attempted=await reserve(kind,run+'-'+kind);
      return attempted;
     },fetch,(value,label)=>{code=value;reason=label});
     const answer=await client.respond([{role:'user',content:'Reply with only the digits for 17 plus 25.'}]);
     passed=answer.trim()==='42';
    }catch{ /* Never log provider payloads or errors. */ }
    app.log.info('Synthetic AI check '+provider+' '+(attempted?(passed?'passed':'failed'):'skipped')+' HTTP '+code+(passed?'':' '+reason));
   }
  }
 };
}
