import type {FastifyInstance} from 'fastify';
import {configuredAI} from './free.js';
import type {AIProvider} from './provider.js';

// Keep provider credentials and user messages on separate execution paths.
export function registerSyntheticProbe(app:FastifyInstance,env:NodeJS.ProcessEnv,cloud:AIProvider|undefined=configuredAI(app,env)){
 if(!cloud)return;
 let pending=false;
 app.post('/api/v1/diagnostics/reasoning',{bodyLimit:128},async(req,res)=>{
  if(req.body!==undefined||Object.keys(req.query as object).length)return res.code(400).send({error:'No input accepted'});
  if(pending)return res.code(429).send({error:'Check running'});
  pending=true;
  try{
   const result=await cloud.respond([{role:'user',content:'Synthetic service check. Reply with only the digits for 17 plus 25.'}]);
   return {passed:result.trim()==='42'};
  }catch{return res.code(503).send({error:'Synthetic check unavailable'})}
  finally{pending=false}
 });
}
