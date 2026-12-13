export class SupplyHubReader{
 constructor(private readonly base:string,private readonly token:string){
 const url=new URL(base);
 if(url.protocol!=='https:'||url.hostname!=='supplyhub-api.onrender.com'||url.username||url.password||url.port)throw Error('Untrusted SupplyHub origin');
 }
 async health(){
 const r=await fetch(new URL('/',this.base),{method:'GET',headers:{Authorization:'Bearer '+this.token},redirect:'error',signal:AbortSignal.timeout(15000)});
 return {reachable:r.ok,status:r.status};
 }
}
