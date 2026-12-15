import {study} from './research.js';
import {hasDeviceAccess} from './access.js';
import {agentSchema,planTask} from './agents/router.js';
import {agents} from './agents/catalog.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {and,eq,desc,sql} from 'drizzle-orm';
import {z} from 'zod';
import {connectDatabase} from './db/client.js';
import {tasks,users,auditEvents} from './db/schema.js';
import {transition,type TaskState} from './tasks/state.js';
const digest=(s:string)=>createHash('sha256').update(s).digest();
export function registerWorkspace(app:FastifyInstance,config:{token:string;ownerId:string;databaseUrl:string}){
 if(config.token.length<32)throw new Error('Token too short');
 const ownerId=z.string().uuid().parse(config.ownerId);
 const {db,close}=connectDatabase(config.databaseUrl);
 app.addHook('onClose',async()=>{await close();});
 app.register(async routes=>{
 routes.addHook('preHandler',async(req,res)=>{
 if(!hasDeviceAccess(req)&&!timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+config.token)))return res.code(401).send({error:'Unauthorized'});
 const owner=await db.select({id:users.id}).from(users).where(eq(users.id,ownerId)).limit(1);
 if(!owner.length)return res.code(503).send({error:'Owner not provisioned'});
 });
 routes.get('/agents',async()=>({agents}));
 routes.get('/tasks',async()=>({tasks:await db.select().from(tasks).where(eq(tasks.ownerId,ownerId)).orderBy(desc(tasks.createdAt)).limit(100)}));
 routes.post('/tasks',{bodyLimit:8192},async(req,res)=>{
 const p=z.object({title:z.string().trim().min(1).max(200),description:z.string().max(4000).default(''),study:study.optional(),followUp:z.literal("review").optional(),requestId:z.string().uuid().optional(),dependsOn:z.string().uuid().optional(),priority:z.enum(["normal","high","low"]).default("normal"),agent:agentSchema.default('auto'),runAt:z.string().datetime().transform(v=>new Date(v).toISOString()).optional()}).strict().safeParse(req.body);
 if(!p.success)return res.code(400).send({error:'Invalid task'});
 if(hasDeviceAccess(req)&&(p.data.followUp||p.data.study||p.data.priority!=='normal'||p.data.dependsOn))return res.code(403).send({error:'Owner required'});
 if(p.data.followUp){
  if(!p.data.runAt||!p.data.requestId||p.data.study||p.data.dependsOn)return res.code(400).send({error:'Scheduled review required'});
  p.data.title='Review patterns and outcomes';
  p.data.description='';
  p.data.agent='learning';
 }
 if(p.data.study){
  p.data.title='Zimbabwe · '+p.data.study;
  p.data.agent='research';
  p.data.description='';
 }
 const task=await db.transaction(async tx=>{
 await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
 if(p.data.requestId){
  const [prior]=await tx.select().from(tasks).where(and(eq(tasks.ownerId,ownerId),
   sql`coalesce(${tasks.payload}->>'requestId',${tasks.payload}->'input'->>'requestId')=${p.data.requestId}`)).limit(1);
  if(prior){
   const priorBody=prior.payload as Record<string,unknown>;
   const existing=(priorBody.input??priorBody) as Record<string,unknown>;
   const same=['title','description','followUp','study','runAt','priority','dependsOn','agent'].every(k=>existing[k]===(p.data as Record<string,unknown>)[k]);
   return same?prior:null;
  }
 }
 if(p.data.followUp){
  const [queued]=await tx.select({id:tasks.id}).from(tasks).where(and(eq(tasks.ownerId,ownerId),
   sql`${tasks.payload}->>'followUp'='review' and ${tasks.status} in ('pending','running')`)).limit(1);
  if(queued)return null;
 }
 if(p.data.dependsOn){
  const [parent]=await tx.select({status:tasks.status}).from(tasks).where(and(eq(tasks.ownerId,ownerId),eq(tasks.id,p.data.dependsOn)));
  if(!parent||['cancelled','failed'].includes(parent.status))return null;
 }
 if(p.data.study){
  const [recent]=await tx.select().from(tasks).where(and(eq(tasks.ownerId,ownerId),
   sql`coalesce(${tasks.payload}->>'study',${tasks.payload}->'input'->>'study')=${p.data.study}`,
   sql`(${tasks.status} in ('pending','running') or (${tasks.status}='succeeded' and ${tasks.claimedAt}>now()-interval '24 hours'))`)).limit(1);
  if(recent)return null;
 }
 const [created]=await tx.insert(tasks).values({ownerId,payload:{...p.data,routing:planTask(p.data.title,p.data.description,p.data.agent)}}).returning();
 await tx.insert(auditEvents).values({ownerId,action:'task.created',details:{taskId:created.id}});
 return created;
 });
 if(!task)return res.code(409).send({error:'Conflict or unavailable dependency'});
 return res.code(201).send({task});
 });
 routes.post('/tasks/:id/cancel',async(req,res)=>{
 const p=z.object({id:z.string().uuid()}).safeParse(req.params);
 if(!p.success)return res.code(400).send({error:'Invalid ID'});
 const [task]=await db.select().from(tasks).where(and(eq(tasks.id,p.data.id),eq(tasks.ownerId,ownerId))).limit(1);
 if(!task)return res.code(404).send({error:'Not found'});
 if(task.status!=='pending')return res.code(409).send({error:'Only pending tasks can be cancelled'});
 const status=transition(task.status as TaskState,'cancelled');
 const updated=await db.transaction(async tx=>{
 const [row]=await tx.update(tasks).set({status}).where(and(eq(tasks.id,task.id),eq(tasks.ownerId,ownerId),eq(tasks.status,task.status))).returning();
 if(row)await tx.insert(auditEvents).values({ownerId,action:'task.cancelled',details:{taskId:row.id}});
 return row;
 });
 if(!updated)return res.code(409).send({error:'Task changed'});
 return {task:updated};
 });
 },{prefix:'/api/v1'});
}
