export interface Message {role:'user'|'assistant';content:string}
export interface AIProvider {respond(messages:readonly Message[]):Promise<string>}
export class OpenAIProvider implements AIProvider {
 constructor(private readonly key:string,private readonly model:string){}
 async respond(messages:readonly Message[]):Promise<string>{
 const res=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+this.key,'Content-Type':'application/json'},body:JSON.stringify({model:this.model,input:messages,store:false}),signal:AbortSignal.timeout(60000)});
 if(!res.ok) throw new Error('AI provider HTTP '+res.status);
 const data=await res.json() as {output?:{type:string;content?:{type:string;text?:string}[]}[]};
 const answer=data.output?.filter(x=>x.type==='message').flatMap(x=>x.content??[]).filter(x=>x.type==='output_text').map(x=>x.text??'').join('\n');
 if(!answer) throw new Error('Empty provider response');return answer;
 }
}
