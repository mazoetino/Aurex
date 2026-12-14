import type {FastifyInstance} from 'fastify';
import {sql} from 'drizzle-orm';
import {connectDatabase} from './db/client.js';

export function registerOperations(app:FastifyInstance,probe:()=>Promise<boolean>){
 let stamp=0;
 let ready=false;
 let checking:Promise<boolean>|undefined;
 app.get('/ready',async(_,res)=>{
  res.header('Cache-Control','no-store');
  if(Date.now()-stamp>15000){
   checking??=probe().catch(()=>false).finally(()=>{checking=undefined;stamp=Date.now()});
   ready=await checking;
  }
  return res.code(ready?200:503).send({ready});
 });
 app.setErrorHandler((error,_req,res)=>{
  const code=(error as {statusCode?:number})?.statusCode;
  const status=code&&Number.isInteger(code)&&code>=400&&code<500?code:500;
  if(status===500)app.log.error('Request failed internally');
  return res.code(status).send({error:status===500?'Service unavailable':'Invalid request'});
 });
}
export function workspaceProbe(app:FastifyInstance,url?:string,ownerId?:string){
 if(!url||!ownerId)return async()=>false;
 const {db,close}=connectDatabase(url);
 app.addHook('onClose',close);
 return async()=>{
  const result=await db.execute(sql`select exists(select 1 from users where id=${ownerId}::uuid)
   and has_table_privilege(current_user,'public.tasks','SELECT')
   and has_table_privilege(current_user,'public.messages','SELECT')
   and (select bool_and(has_table_privilege(current_user,'public.knowledge',p))
        from unnest(array['SELECT','INSERT','UPDATE','DELETE']) perms(p)) as ready`);
  return result.rows[0]?.ready===true;
 };
}
