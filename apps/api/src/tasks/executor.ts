import {research,study} from '../research.js';
import {calculate} from '../commands.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import {agentSchema,selectAgent,workOnTask} from '../agents/router.js';
import type {AgentId} from '../agents/catalog.js';
import type {FastifyInstance} from 'fastify';
import {and,eq,asc,gte,count,sql} from 'drizzle-orm';
import {z} from 'zod';
import {connectDatabase} from '../db/client.js';
import {tasks,auditEvents,executorControls} from '../db/schema.js';
import type {AIProvider} from '../ai/provider.js';
const payloadSchema=z.object({followUp:z.literal('review').optional(),study:study.optional(),title:z.string().min(1).max(200),description:z.string().max(4000).default(''),agent:agentSchema.default('auto')});
export function registerExecutor(app:FastifyInstance,config:{databaseUrl:string;ownerId:string;provider?:AIProvider;token:string;dailyLimit:number;researchFetch?:typeof fetch}){
 const ownerId=z.string().uuid().parse(config.ownerId);
 const {db,close}=connectDatabase(config.databaseUrl);
 let stopped=false;
 let nextDelay:number|undefined;
 async function control(paused:boolean){
  await db.transaction(async tx=>{
   await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
   await tx.insert(executorControls).values({ownerId,paused})
    .onConflictDoUpdate({target:executorControls.ownerId,set:{paused}});
   await tx.insert(auditEvents).values({ownerId,action:paused?'executor.paused':'executor.resumed'});
  });
 }
 let requested=false;
 app.addHook('onResponse',async (req,res)=>{
  if(res.statusCode>=400)return;
  if(req.method==='POST'&&['/api/v1/tasks','/api/v1/tasks/:id/cancel','/api/v1/executor/resume'].includes(req.routeOptions.url??'')){
   if(active)requested=true;
   else {if(timer)clearTimeout(timer);schedule(0);}
  }
 });

 let timer:ReturnType<typeof setTimeout>|undefined;
 let active:Promise<void>|undefined;
 const digest=(s:string)=>createHash('sha256').update(s).digest();
 app.post('/api/v1/executor/pause',async(req,res)=>{
 if(!timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+config.token)))return res.code(401).send({error:'Unauthorized'});
 await control(true);return {paused:true,active:!!active};
 });
 app.post('/api/v1/executor/resume',async(req,res)=>{
 if(!timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+config.token)))return res.code(401).send({error:'Unauthorized'});
 await control(false);return {paused:false};
 });
 async function tick(){
 const job=await db.transaction(async tx=>{
 await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
 const [state]=await tx.select().from(executorControls).where(eq(executorControls.ownerId,ownerId));
 // Unknown outcomes must never trigger an automatic repeat of a provider call.
 const expired=await tx.update(tasks).set({
  status:'failed',
  payload:sql`jsonb_build_object('input',${tasks.payload},'error','Worker interrupted. Review before resubmitting.')`
 }).where(and(eq(tasks.ownerId,ownerId),eq(tasks.status,'running'),
  sql`coalesce(${tasks.claimedAt},${tasks.createdAt}) < now() - interval '10 minutes'`))
 .returning({id:tasks.id});
 if(expired.length)await tx.insert(auditEvents).values(expired.map(row=>({
  ownerId,action:'task.interrupted',details:{taskId:row.id}
 })));
 if(state?.paused)return;
 const blocked=await tx.update(tasks).set({
  status:'failed',payload:sql`jsonb_build_object('input',${tasks.payload},'error','Prerequisite failed or was cancelled.')`
 }).where(and(eq(tasks.ownerId,ownerId),eq(tasks.status,'pending'),
  sql`exists(select 1 from tasks parent where parent."ownerId"=${ownerId} and parent.id::text=("tasks"."payload"->>'dependsOn') and parent.status in ('cancelled','failed'))`))
  .returning({id:tasks.id});
 if(blocked.length){
  requested=true;
  await tx.insert(auditEvents).values(blocked.map(row=>({ownerId,action:'task.blocked',details:{taskId:row.id}})));
 }
 const day=new Date();day.setUTCHours(0,0,0,0);
 const [usage]=await tx.select({total:count()}).from(auditEvents).where(and(eq(auditEvents.ownerId,ownerId),eq(auditEvents.action,'task.claimed'),gte(auditEvents.createdAt,day)));
 if((usage?.total??0)>=config.dailyLimit){
  nextDelay=Math.max(1000,day.getTime()+86400000-Date.now()+1000);
  return;
 }
 const due=sql`coalesce((${tasks.payload}->>'runAt')::timestamptz,${tasks.createdAt})`;
 const eligible=and(eq(tasks.ownerId,ownerId),eq(tasks.status,'pending'),
  sql`(${tasks.payload}->>'dependsOn' is null or exists(select 1 from tasks parent where parent."ownerId"=${ownerId} and parent.id::text=("tasks"."payload"->>'dependsOn') and parent.status='succeeded'))`,
  config.provider?undefined:sql`(${tasks.payload}->>'study' is not null or ${tasks.payload}->>'followUp'='review' or lower(split_part(${tasks.payload}->>'title',' ',1)) in ('/calc','/margin'))`
 );
 const [candidate]=await tx.select().from(tasks).where(and(eligible,sql`${due} <= now()`))
  .orderBy(sql`case ${tasks.payload}->>'priority' when 'high' then 0 when 'low' then 2 else 1 end`,asc(due),asc(tasks.id)).limit(1).for('update',{skipLocked:true});
 if(!candidate){
  const [wake]=await tx.select({delay:sql<number>`extract(epoch from (min(${due})-now()))*1000`})
   .from(tasks).where(eligible);
  if(wake?.delay!=null)nextDelay=Math.max(1000,Math.min(86400000,Math.ceil(Number(wake.delay))));
  const [running]=await tx.select({id:tasks.id}).from(tasks)
   .where(and(eq(tasks.ownerId,ownerId),eq(tasks.status,'running'))).limit(1);
  if(running)nextDelay=Math.min(nextDelay??601000,601000);
  return;
 }
 const [claimed]=await tx.update(tasks).set({status:'running',claimedAt:sql`now()`}).where(and(eq(tasks.id,candidate.id),eq(tasks.ownerId,ownerId),eq(tasks.status,'pending'))).returning();
 if(claimed)await tx.insert(auditEvents).values({ownerId,action:'task.claimed',details:{taskId:claimed.id}});
 return claimed;
 });
 if(!job)return;
 requested=true;
 let result:string|undefined;
 let reviewer:AgentId|undefined;
 let review:string|undefined;
 let agent:AgentId|undefined;
 let error:string|undefined;
 const parsed=payloadSchema.safeParse(job.payload);
 if(!parsed.success)error='Invalid task payload';
 else {
 agent=selectAgent(parsed.data.title,parsed.data.description,parsed.data.agent);
 const builtIn=calculate(parsed.data.title);
 if(parsed.data.followUp){
  agent='learning';
  result='Open My memory and review patterns and outcomes.';
 }else if(parsed.data.study){
  agent='research';
  try{result=await research(parsed.data.study,config.researchFetch)}
  catch{error='Public source unavailable or inconsistent. No finding recorded.'}
 }else if(builtIn!==undefined){
  agent='finance';
  if(/^(Use |Cannot |Result exceeds)/.test(builtIn))error=builtIn;
  else result=builtIn;
 }else if(!config.provider)error='No local model';
 else try{({result,reviewer,review}=await workOnTask(config.provider,parsed.data));}
 catch{error='AI provider failed';}
 }
 const status=error?'failed':'succeeded';
 await db.transaction(async tx=>{
 const [updated]=await tx.update(tasks).set({status,payload:{input:job.payload,agent,reviewer,review,result,error,completedAt:new Date().toISOString()}}).where(and(eq(tasks.id,job.id),eq(tasks.ownerId,ownerId),eq(tasks.status,'running'))).returning();
 if(updated)await tx.insert(auditEvents).values({ownerId,action:'task.'+status,details:{taskId:job.id,agent:agent??null,reviewer:reviewer??null,review:review??null}});
 });
 }
 function schedule(delay:number){
 if(stopped)return;
 timer=setTimeout(()=>{
 timer=undefined;
 requested=false;
 nextDelay=undefined;
 active=tick().catch(()=>{
  app.log.error('Task executor iteration failed');
  nextDelay=60000;
 }).finally(()=>{
  active=undefined;
  if(requested)schedule(1000);
  else if(nextDelay!==undefined)schedule(nextDelay);
 });
 },delay);
 }
 app.addHook('onReady',async()=>{schedule(0);});
 app.addHook('onClose',async()=>{stopped=true;if(timer)clearTimeout(timer);await active;await close();});
}
