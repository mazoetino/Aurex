const scoped=new WeakSet<object>();
export const hasDeviceAccess=(req:object)=>scoped.has(req);
import {devices} from './devices.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
const hash=(value:string)=>createHash('sha256').update(value).digest();

export function registerAccess(app:FastifyInstance,token?:string,clock=Date.now){
 const expected=token && token.length>=32 ? hash('Bearer '+token) : undefined;
 let paired:ReturnType<typeof devices>;
 let start=clock(),requests=0;
 app.addHook('onRequest',async(req,res)=>{
  if(!req.routeOptions.url?.startsWith('/api/'))return;
  res.header('Cache-Control','no-store');
  const auth=req.headers.authorization??'';
  if(expected&&!timingSafeEqual(expected,hash(auth))){
   const id=paired(auth,req.method,req.routeOptions.url);
   if(!id)return res.code(401).send({error:'Forbidden'});
   req.log.info({deviceId:id,route:req.routeOptions.url},'Scoped device access');
   scoped.add(req);
  }
  if(!expected)
   return res.code(401).send({error:'Unauthorized'});
  const now=clock();
  if(now-start>=60000){start=now;requests=0}
  if(++requests>120)return res.header('Retry-After',Math.ceil((start+60000-now)/1000))
   .code(429).send({error:'Owner request limit reached'});
 });
 paired=devices(app,clock);
}
