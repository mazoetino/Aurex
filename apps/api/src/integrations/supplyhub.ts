export class SupplyHubReader{
 constructor(private readonly base:string,private readonly token:string,private readonly send:typeof fetch=fetch){
 const url=new URL(base);
 if(url.protocol!=='https:'||url.hostname!=='supplyhub-api.onrender.com'||url.username||url.password||url.port)throw Error('Untrusted SupplyHub origin');
 }
 async health(){
 const r=await this.send(new URL('/',this.base),{method:'GET',headers:{Authorization:'Bearer '+this.token},redirect:'error',signal:AbortSignal.timeout(15000)});
 return {reachable:r.ok,status:r.status};
 }
}
