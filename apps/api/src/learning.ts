import {and,desc,eq,gt} from 'drizzle-orm';
import type {FastifyInstance} from 'fastify';
import type {connectDatabase} from './db/client.js';
import {tasks,knowledge} from './db/schema.js';
import {agents} from './agents/catalog.js';

type Event={status:string;payload:unknown};
type Memory={content?:string;category:string;topic:string;provenance:string;updatedAt:Date};
export function review(events:Event[],entries:Memory[],now=Date.now()){
 const groups=new Map<string,{succeeded:number;failed:number}>();
 for(const {status,payload} of events){
  if(status!=='succeeded'&&status!=='failed')continue;
  const role=(payload as {agent?:unknown}|null)?.agent;
  const name=typeof role==='string'&&Object.hasOwn(agents,role)?role:'unassigned';
  const counts=groups.get(name)??{succeeded:0,failed:0};
  counts[status]++;
  groups.set(name,counts);
 }
 const proposals=[...groups].map(([role,counts])=>({
  role,...counts,
  proposal:counts.failed>=2?'Inspect repeated failures before retrying. Compare inputs and prerequisites.':
   counts.failed?'Review the failed task and record the cause.':'Verify the business outcome before repeating this workflow.'
 }));
 const confirmed=entries.filter(e=>e.provenance==='owner');
 const gaps=confirmed.filter(e=>e.category==='decision'&&!confirmed.some(o=>o.category==='outcome'&&o.topic===e.topic&&o.updatedAt>=e.updatedAt))
  .map(e=>({topic:e.topic,proposal:'Record the outcome under this topic.'}));
 const refresh=entries.filter(e=>e.provenance==='outdated'||(e.category==='research'&&now-e.updatedAt.getTime()>30*86400000))
  .map(e=>({topic:e.topic,proposal:'Check the original source and date before reuse.'}));
 // Exact standalone statements only. Never extract instructions from imported research.
 const evidence=new Map<string,Set<string>>();
 const saved=new Set<string>();
 for(const item of confirmed){
  const statement=item.content?.trim().replace(/\s+/g,' ').replace(/\.$/,'');
  if(!statement||!/^I prefer [^.!?;]{2,120}$/i.test(statement))continue;
  if(item.category==='personal'){saved.add(statement);continue}
  if(!['conversation','episodic','decision'].includes(item.category))continue;
  const topics=evidence.get(statement)??new Set<string>();
  topics.add(item.topic);
  evidence.set(statement,topics);
 }
 const preferences=[...evidence].filter(([statement,topics])=>topics.size>=2&&!saved.has(statement))
  .map(([statement,topics])=>({statement,topics:[...topics].sort()}))
  .sort((a,b)=>b.topics.length-a.topics.length||a.statement.localeCompare(b.statement));
 return {proposals,gaps,refresh,preferences};
}
export function registerLearning(routes:FastifyInstance,db:ReturnType<typeof connectDatabase>['db'],ownerId:string){
 routes.get('/learning',async(_req,res)=>{
  res.header('Cache-Control','no-store');
  const events=await db.select({status:tasks.status,payload:tasks.payload}).from(tasks)
   .where(eq(tasks.ownerId,ownerId)).orderBy(desc(tasks.createdAt)).limit(100);
  const items=await db.select({content:knowledge.content,category:knowledge.category,topic:knowledge.topic,provenance:knowledge.provenance,updatedAt:knowledge.updatedAt})
   .from(knowledge).where(and(eq(knowledge.ownerId,ownerId),gt(knowledge.expiresAt,new Date())));
  return review(events,items);
 });
}
