import {and,desc,eq,gte,inArray} from 'drizzle-orm';
import type {FastifyInstance} from 'fastify';
import {connectDatabase} from './db/client.js';
import {auditEvents} from './db/schema.js';

const actions=['guardian.scope','guardian.revoked','guardian.denied','guardian.limited','guardian.disconnected','executor.paused','executor.resumed'];
export function guardian(app:FastifyInstance,url:string,ownerId:string){
 const {db,close}=connectDatabase(url);
 let missed=0;
 const pending=new Set<Promise<void>>();
 app.addHook('onClose',async()=>{await Promise.all(pending);await close()});
 function record(kind:'scope'|'revoked'|'denied'|'limited'|'disconnected'){
  if(pending.size>=4){missed++;return}
  const write=db.insert(auditEvents).values({ownerId,action:'guardian.'+kind})
   .then(()=>{}).catch(()=>{missed++;app.log.warn('Guardian audit write unavailable')});
  pending.add(write);
  void write.then(()=>pending.delete(write));
 }
 // Only record successful bulk revocation. No headers, tokens, request data or identifiers.
 app.addHook('onResponse',async(req,res)=>{
  if(req.method==='DELETE'&&req.routeOptions.url==='/api/v1/devices'&&res.statusCode===200)record('disconnected');
 });
 async function history(){
  try{
   await Promise.all([...pending]);
   const events=await db.select({action:auditEvents.action,at:auditEvents.createdAt})
    .from(auditEvents).where(and(eq(auditEvents.ownerId,ownerId),inArray(auditEvents.action,actions),
      gte(auditEvents.createdAt,new Date(Date.now()-30*86400000))))
    .orderBy(desc(auditEvents.createdAt)).limit(20);
   return {available:true,missed,events};
  }catch{return {available:false,missed,events:[]}}
 }
 return {record,history};
}
