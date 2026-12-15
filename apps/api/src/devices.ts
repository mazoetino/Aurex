import {randomBytes,randomUUID,createHash} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const endpoints=new Set(['GET /api/v1/tasks','POST /api/v1/tasks','POST /api/v1/chat','POST /api/v1/playback']);
export function devices(app:FastifyInstance,clock=Date.now,policy?:{revoke:boolean;notify:(revoked:boolean)=>void}){
 const attempts=new Map<string,number[]>();
 const entries=new Map<string,{id:string;expires:number}>();
 const sweep=()=>{for(const [key,row] of entries)if(row.expires<=clock()){entries.delete(key);attempts.delete(key)}};
 app.post('/api/v1/devices',async(_,res)=>{
  sweep();
  if(entries.size>=5)return res.code(409).send({error:'Device limit'});
  const token=randomBytes(32).toString('base64url');
  const row={id:randomUUID(),expires:clock()+3600000};
  entries.set(digest('Bearer '+token),row);
  return res.code(201).send({...row,token});
 });
 app.get('/api/v1/devices',async()=>{sweep();return {devices:[...entries].map(([key,row])=>({...row,flagged:(attempts.get(key)?.length??0)>=3}))}});
 app.delete('/api/v1/devices/:id',async(req,res)=>{
  sweep();
  const {id}=req.params as {id:string};
  for(const [key,entry] of entries)if(entry.id===id){entries.delete(key);attempts.delete(key);return {revoked:true}}
  return res.code(404).send({error:'Device session missing'});
 });
 app.delete('/api/v1/devices',async()=>{entries.clear();attempts.clear();return {revoked:true}});
 return (authorization:string,method:string,path:string)=>{
  sweep();
  const key=digest(authorization),device=entries.get(key);
  if(!device)return;
  if(endpoints.has(method+' '+path))return device.id;
  if(policy){
   const now=clock(),history=attempts.get(key)??[];
   if(history.length<3){
    const recent=history.filter(time=>time>now-60000);
    recent.push(now);
    attempts.set(key,recent);
    if(recent.length===3){
     if(policy.revoke){entries.delete(key);attempts.delete(key)}
     policy.notify(policy.revoke);
    }
   }
  }
  return undefined;
 };
}
