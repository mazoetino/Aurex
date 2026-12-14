import {registerLearning} from './learning.js';
import {registerKnowledge} from './knowledge.js';
import {calculate,help} from './commands.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
import {and,eq,desc,asc,count,inArray} from 'drizzle-orm';
import {z} from 'zod';
import {connectDatabase} from './db/client.js';
import {users,conversations,messages,tasks} from './db/schema.js';
import type {AIProvider,Message} from './ai/provider.js';
const digest=(s:string)=>createHash('sha256').update(s).digest();
export function registerMemory(app:FastifyInstance,config:{token:string;ownerId:string;databaseUrl:string;provider?:AIProvider}){
 if(config.token.length<32)throw new Error('Token too short');
 const ownerId=z.string().uuid().parse(config.ownerId);
 const {db,close}=connectDatabase(config.databaseUrl);
 app.addHook('onClose',async()=>{await close();});
 let busy=false;
 app.register(async routes=>{
 routes.addHook('preHandler',async(req,res)=>{
 if(!timingSafeEqual(digest(req.headers.authorization??''),digest('Bearer '+config.token)))return res.code(401).send({error:'Unauthorized'});
 const [owner]=await db.select({id:users.id}).from(users).where(eq(users.id,ownerId)).limit(1);
 if(!owner)return res.code(503).send({error:'Owner not provisioned'});
 });
 registerKnowledge(routes,db,ownerId);
 registerLearning(routes,db,ownerId);
 const owned=async(id:string)=> (await db.select().from(conversations).where(and(eq(conversations.id,id),eq(conversations.ownerId,ownerId))).limit(1))[0];
 const idSchema=z.object({id:z.string().uuid()});
 routes.get('/conversations',async()=>({conversations:await db.select().from(conversations).where(eq(conversations.ownerId,ownerId)).orderBy(asc(conversations.title),asc(conversations.id)).limit(100)}));
 routes.post('/conversations',{bodyLimit:4096},async(req,res)=>{
 const p=z.object({title:z.string().trim().min(1).max(200)}).strict().safeParse(req.body);
 if(!p.success)return res.code(400).send({error:'Invalid title'});
 const [conversation]=await db.insert(conversations).values({ownerId,title:p.data.title}).returning();
 return res.code(201).send({conversation});
 });
 routes.get('/conversations/:id/messages',async(req,res)=>{
 const p=idSchema.safeParse(req.params);
 if(!p.success)return res.code(400).send({error:'Invalid ID'});
 if(!await owned(p.data.id))return res.code(404).send({error:'Not found'});
 const rows=await db.select().from(messages).where(eq(messages.conversationId,p.data.id)).orderBy(desc(messages.createdAt),desc(messages.id)).limit(100);
 return {messages:rows.reverse()};
 });
 routes.post('/conversations/:id/chat',{bodyLimit:16384},async(req,res)=>{
 const p=idSchema.safeParse(req.params);
 const b=z.object({message:z.string().trim().min(1).max(4000)}).strict().safeParse(req.body);
 if(!p.success||!b.success)return res.code(400).send({error:'Invalid input'});
 if(!await owned(p.data.id))return res.code(404).send({error:'Not found'});

 if(busy)return res.code(429).send({error:'Chat busy'});
 busy=true;
 try{
 const input=b.data.message;
 const conversationId=p.data.id;
 const command=input.startsWith('/');
 const note=/^\/note\s+\S/i.test(input);
 let reply:string;
 if(command){
  if(note)reply='Note saved in this conversation.';
  else if(/^\/notes$/i.test(input)){
   const notes=await db.select({content:messages.content}).from(messages)
    .where(and(eq(messages.conversationId,conversationId),eq(messages.role,'note')))
    .orderBy(desc(messages.createdAt),desc(messages.id)).limit(20);
   reply=notes.map(n=>'• '+n.content.replace(/^\/note\s+/i,'')).join('\n')||'No notes in this conversation.';
  }else if(/^\/tasks$/i.test(input)){
   const totals=await db.select({status:tasks.status,total:count()}).from(tasks)
    .where(eq(tasks.ownerId,ownerId)).groupBy(tasks.status).orderBy(asc(tasks.status));
   reply=totals.map(t=>t.status+' '+t.total).join(' · ')||'No tasks yet.';
  }else reply=calculate(input)??help;
 }else{
  if(!config.provider)return res.code(503).send({error:'Provider not configured'});
  const rows=await db.select().from(messages).where(and(eq(messages.conversationId,conversationId),
   inArray(messages.role,['user','assistant']))).orderBy(desc(messages.createdAt),desc(messages.id)).limit(20);
  const history:Message[]=[{role:'user',content:input}];
  for(let i=0;i+1<rows.length;i+=2){
   const answer=rows[i],question=rows[i+1];
   if(answer.role!=='assistant'||question.role!=='user')break;
   const pair:Message[]=[{role:'user',content:question.content},{role:'assistant',content:answer.content}];
   if(Buffer.byteLength(JSON.stringify([...pair,...history]))>24000)break;
   history.unshift(...pair);
  }
  try{reply=await config.provider.respond(history);}catch{return res.code(502).send({error:'Provider unavailable'});}
 }
 await db.transaction(async tx=>{
 await tx.insert(messages).values([{conversationId:p.data.id,role:note?'note':command?'command':'user',content:input,createdAt:new Date()},{conversationId:p.data.id,role:command?'result':'assistant',content:reply,createdAt:new Date(Date.now()+1)}]);
 });
 return {reply};
 }finally{busy=false;}
 });
 },{prefix:'/api/v1'});
}
