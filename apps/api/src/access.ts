import {registerBusinessReview} from './business-review.js';
import type {guardian} from './guardian.js';
const scoped=new WeakSet<object>();
export const hasDeviceAccess=(req:object)=>scoped.has(req);
import {devices} from './devices.js';
import {createHash,timingSafeEqual} from 'node:crypto';
import type {FastifyInstance} from 'fastify';
const hash=(value:string)=>createHash('sha256').update(value).digest();

export function registerAccess(app:FastifyInstance,token?:string,clock=Date.now,audit?:ReturnType<typeof guardian>,autoRevoke=false){
 const expected=token && token.length>=32 ? hash('Bearer '+token) : undefined;
 let paired:ReturnType<typeof devices>;
 let startedAt=clock();
 let start=startedAt,requests=0;
 type Bucket={minute:number;denied:number;limited:number;lastAt:number};
 const recent=new Map<number,Bucket>();
 function expire(minute:number){
  for(const key of recent.keys())if(key<=minute-60||key>minute)recent.delete(key);
 }
 function record(kind:'denied'|'limited'){
  const now=clock(),minute=Math.floor(now/60000);
  let bucket=recent.get(minute);
  if(!bucket){
   expire(minute);
   bucket={minute,denied:0,limited:0,lastAt:now};
   recent.set(minute,bucket);
  }
  bucket.lastAt=now;
  bucket[kind]++;
  if((kind==='denied'&&bucket.denied===5)||(kind==='limited'&&bucket.limited===1))audit?.record(kind);
  if(kind==='denied'&&bucket.denied===5)app.log.warn({event:'access.denials',minute},'Repeated access denials');
  if(kind==='limited'&&bucket.limited===1)app.log.warn({event:'access.throttled',minute},'Request limit enforced');
 }
 app.addHook('onRequest',async(req,res)=>{
  if(!req.routeOptions.url?.startsWith('/api/'))return;
  res.header('Cache-Control','no-store');
  const auth=req.headers.authorization??'';
  if(expected&&!timingSafeEqual(expected,hash(auth))){
   const id=paired(auth,req.method,req.routeOptions.url);
   if(!id){record('denied');return res.code(401).send({error:'Forbidden'})}
   req.log.info({deviceId:id,route:req.routeOptions.url},'Scoped device access');
   scoped.add(req);
  }
  if(!expected)
   return res.code(401).send({error:'Unauthorized'});
  const now=clock();
  if(now-start>=60000){start=now;requests=0}
  if(++requests>120){record('limited');return res.header('Retry-After',Math.ceil((start+60000-now)/1000))
   .code(429).send({error:'Owner request limit reached'})}
 });
 registerBusinessReview(app,hasDeviceAccess);
 let lastScopeAlert:{at:number;revoked:boolean}|undefined;
 paired=devices(app,clock,{revoke:autoRevoke,notify:revoked=>{
  lastScopeAlert={at:clock(),revoked};
  audit?.record(revoked?'revoked':'scope');
  app.log.warn({event:'companion.scope',revoked},'Repeated companion scope violations');
 }});
 app.get('/api/v1/security/report',async(req,res)=>{
  if(hasDeviceAccess(req))return res.code(403).send({error:'Owner required'});
  const now=clock(),minute=Math.floor(now/60000);
  expire(minute);
  const rows=[...recent.values()].reverse();
  return {autoRevoke,lastScopeAlert,history:await audit?.history()??null,since:Math.max(startedAt,(minute-59)*60000),asOf:now,
   denied:rows.reduce((sum,b)=>sum+b.denied,0),limited:rows.reduce((sum,b)=>sum+b.limited,0),
   repeated:rows.some(b=>b.denied>=5),recent:rows.slice(0,5)};
 });
 // Called once before listen(), after the internal access-control probe.
 return ()=>{recent.clear();startedAt=clock()};
}
