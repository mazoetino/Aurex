import {z} from 'zod';
import type {FastifyInstance} from 'fastify';
const count=z.number().int().min(0).max(1000000);
const snapshot=z.object({
 denied:count,privilegeChanges:count,backupFailures:count
}).strict();

export function registerBusinessReview(app:FastifyInstance,isDevice:(req:object)=>boolean){
 app.post('/api/v1/security/business-review',{bodyLimit:512},async(req,res)=>{
  if(isDevice(req))return res.code(403).send({error:'Owner required'});
  const parsed=snapshot.safeParse(req.body);
  if(!parsed.success)return res.code(400).send({error:'Three aggregate counts required'});
  const {denied,privilegeChanges,backupFailures}=parsed.data;
  const checks:string[]=[];
  if(privilegeChanges)checks.push('Match permission changes to approved requests. Escalate any unexplained change.');
  if(backupFailures)checks.push('Check the last successful backup and verify recovery in an isolated environment.');
  if(denied>=5)checks.push('Review repeated denials for retry loops, expired sessions or unexpected sources.');
  else if(denied)checks.push('Compare rejected access with expected sign-in activity.');
  if(!checks.length)checks.push('No signals in these counts. Other risks remain unassessed.');
  return {source:'owner-summary',checks};
 });
}
