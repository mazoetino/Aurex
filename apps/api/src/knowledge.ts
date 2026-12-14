import {randomUUID} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {and,eq,gt,lte,sql} from 'drizzle-orm';
import {z} from 'zod';
import type {connectDatabase} from './db/client.js';
import {knowledge,auditEvents} from './db/schema.js';

const category=z.enum(['personal','business','semantic','episodic','procedural','conversation','research','decision','outcome','working']);
const text=(max:number)=>z.string().trim().min(1).max(max).refine(v=>!/(?:password|api[_ -]?key|secret|bearer|private key|postgres(?:ql)?:\/\/)/i.test(v));
const entry=z.object({
 category,topic:text(90).transform(v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,' ')).pipe(text(90)),
 content:text(1000),provenance:z.enum(['owner','observation','assumption','outdated']),
 days:z.number().int().min(1).max(365),consent:z.literal(true)
}).strict();
const version=z.object({id:z.string().uuid(),revision:z.string().uuid()}).strict();
const weight:Record<string,number>={owner:4,observation:2,assumption:1,outdated:0};
const concepts=new Map<string,string>();
for(const group of [
 ['supplier','suppliers','vendor','vendors','sourcing','procurement'],
 ['stock','inventory','stockroom'],['clients','customer','customers','client'],
 ['expenses','expense','costs','cost'],['prices','price','pricing'],
 ['delivery','shipping','deliveries'],['goals','goal','objective','objectives'],
 ['preferences','preference','preferred'],['income','earnings'],['sales','sale']
])for(const token of group)concepts.set(token,group[0]);
const tokens=(s:string)=>new Set(s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu));
const concept=(term:string)=>concepts.get(term)??term;
export function rank(rows:(typeof knowledge.$inferSelect)[],query:string){
 const terms=tokens(query);
 if(!terms.size&&query.trim())return [];
 return rows.map(row=>{
  const topic=tokens(row.topic);
  const words=tokens(row.topic+' '+row.content);
  const related=new Set([...words].map(concept));
  let score=0;
  for(const term of terms){
   if(topic.has(term))score+=24;
   else if(words.has(term))score+=16;
   else if(related.has(concept(term)))score+=10;
  }
  return {...row,relevance:score+(weight[row.provenance]??0)};
 }).filter(x=>!terms.size||x.relevance>=10)
 .sort((a,b)=>b.relevance-a.relevance||b.updatedAt.getTime()-a.updatedAt.getTime());
}

// Register only within the owner-authenticated memory scope.
export function registerKnowledge(routes:FastifyInstance,db:ReturnType<typeof connectDatabase>['db'],ownerId:string){
 routes.get('/knowledge/status',async()=>{
  const result=await db.execute(sql`select coalesce(bool_and(has_table_privilege(current_user,to_regclass('public.knowledge'),permission)),false) as ready from unnest(array['SELECT','INSERT','UPDATE','DELETE']) permissions(permission)`);
  return {ready:result.rows[0]?.ready===true};
 });
 const owned=eq(knowledge.ownerId,ownerId);
 const active=()=>and(owned,gt(knowledge.expiresAt,new Date()));
 const sweep=async()=>db.delete(knowledge).where(and(owned,lte(knowledge.expiresAt,new Date())));
 routes.post('/knowledge/search',{bodyLimit:1024},async(req,res)=>{
  const p=z.object({query:z.string().trim().max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.code(400).send({error:'Invalid query'});
  await sweep();
  return {entries:rank(await db.select().from(knowledge).where(active()),p.data.query)};
 });
 for(const op of ['save','correct','forget'] as const){
  routes.post('/knowledge/'+op,{bodyLimit:8192},async(req,res)=>{
   const ref=version.safeParse(req.body);
   const data=entry.extend({revision:z.string().uuid(),id:z.string().uuid()}).safeParse(req.body);
   const fresh=entry.safeParse(req.body);
   if(op==='forget'?!ref.success:op==='correct'?!data.success:!fresh.success)
    return res.code(400).send({error:'Invalid memory request'});
   const input=data.data??fresh.data;
   const target=ref.data??data.data;
   await sweep();
   return db.transaction(async tx=>{
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${ownerId}))`);
    const match=target?and(active(),eq(knowledge.id,target.id),eq(knowledge.revision,target.revision)):undefined;
    let row:typeof knowledge.$inferSelect|undefined;
    if(op==='forget'&&match){
     [row]=await tx.delete(knowledge).where(match).returning();
    }else if(input){
     const {category,topic,content,provenance,days}=input;
     const values={category,topic,content,provenance,expiresAt:new Date(Date.now()+86400000*(category==='working'?1:days))};
     if(op==='save'){
      const existing=await tx.select().from(knowledge).where(active()).limit(500);
      const prior=existing.find(x=>x.topic===topic&&x.category===category);
      if(prior&&prior.content===content&&prior.provenance===provenance)return {entry:prior,duplicate:true};
      if(prior||existing.length>=500)return res.code(409).send({error:'Review existing entries'});
      [row]=await tx.insert(knowledge).values({...values,ownerId}).returning();
     }else if(match){
      [row]=await tx.update(knowledge).set({...values,updatedAt:new Date(),revision:randomUUID()})
       .where(and(match,eq(knowledge.topic,topic),eq(knowledge.category,category))).returning();
     }
    }
    if(!row)return res.code(409).send({error:'Refresh before editing'});
    await tx.insert(auditEvents).values({ownerId,action:'knowledge.'+op,details:{id:row.id,revision:row.revision}});
    return op==='forget'?{deleted:true}:{entry:row};
   });
  });
 }
}
