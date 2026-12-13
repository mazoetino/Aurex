import type {FastifyInstance} from 'fastify';
import {and,eq,asc} from 'drizzle-orm';
import {z} from 'zod';
import {connectDatabase} from '../db/client.js';
import {tasks,auditEvents} from '../db/schema.js';
import type {AIProvider} from '../ai/provider.js';
const payloadSchema=z.object({title:z.string().min(1).max(200),description:z.string().max(4000).default('')});
export function registerExecutor(app:FastifyInstance,config:{databaseUrl:string;ownerId:string;provider:AIProvider}){
 const ownerId=z.string().uuid().parse(config.ownerId);
 const {db,close}=connectDatabase(config.databaseUrl);
 let stopped=false;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let active:Promise<void>|undefined;
 async function tick(){
 const job=await db.transaction(async tx=>{
 const [candidate]=await tx.select().from(tasks).where(and(eq(tasks.ownerId,ownerId),eq(tasks.status,'pending'))).orderBy(asc(tasks.createdAt),asc(tasks.id)).limit(1).for('update',{skipLocked:true});
 if(!candidate)return;
 const [claimed]=await tx.update(tasks).set({status:'running'}).where(and(eq(tasks.id,candidate.id),eq(tasks.ownerId,ownerId),eq(tasks.status,'pending'))).returning();
 if(claimed)await tx.insert(auditEvents).values({ownerId,action:'task.claimed',details:{taskId:claimed.id}});
 return claimed;
 });
 if(!job)return;
 let result:string|undefined;
 let error:string|undefined;
 const parsed=payloadSchema.safeParse(job.payload);
 if(!parsed.success)error='Invalid task payload';
 else {
 try{result=await config.provider.respond([{role:'user',content:'Provide a text-only analysis or plan for the following task. You have no tools and cannot perform external actions. Do not claim to have executed them. Task: '+JSON.stringify(parsed.data)}]);}
 catch{error='AI provider failed';}
 }
 const status=error?'failed':'succeeded';
 await db.transaction(async tx=>{
 const [updated]=await tx.update(tasks).set({status,payload:{input:job.payload,result,error,completedAt:new Date().toISOString()}}).where(and(eq(tasks.id,job.id),eq(tasks.ownerId,ownerId),eq(tasks.status,'running'))).returning();
 if(updated)await tx.insert(auditEvents).values({ownerId,action:'task.'+status,details:{taskId:job.id}});
 });
 }
 function schedule(delay:number){
 if(stopped)return;
 timer=setTimeout(()=>{
 active=tick().catch(()=>{app.log.error('Task executor iteration failed');}).finally(()=>{active=undefined;schedule(1000);});
 },delay);
 }
 app.addHook('onReady',async()=>{schedule(0);});
 app.addHook('onClose',async()=>{stopped=true;if(timer)clearTimeout(timer);await active;await close();});
}
