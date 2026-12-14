import type {FastifyInstance} from 'fastify';

// Run before binding the public socket. Never log credentials or response bodies.
export async function verifyWorkspace(app:FastifyInstance,token:string){
 const headers={authorization:'Bearer '+token};
 const memory=await app.inject({method:'GET',url:'/api/v1/knowledge/status',headers});
 const denied=await app.inject({method:'GET',url:'/api/v1/tasks'});
 if(denied.statusCode!==401)throw Error('Access control check failed');
 for(const name of ['tasks','conversations','agents']){
  const result=await app.inject({method:'GET',url:'/api/v1/'+name,headers});
  if(result.statusCode!==200)throw Error('Workspace startup check failed for '+name);
  const payload=result.json()[name];
  if(name==='agents'?!payload||!Object.keys(payload).length:!Array.isArray(payload))
   throw Error('Workspace response check failed for '+name);
 }
 if(memory.statusCode!==200||memory.json()?.ready!==true)throw Error("Memory unavailable");
}
