// No inbound listener. Only an explicitly confirmed question crosses the device boundary.
export const clean=(value:string)=>value.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
export function notesFor(query:string,notes:string[]){
 const terms=(s:string)=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)??[]);
 const words=terms(query);
 for(const word of 'the and for what how where when who why have you your can about with from this that are was would should please tell remember'.split(' '))words.delete(word);
 return notes.map((note,i)=>({i,note,score:[...terms(note)].filter(w=>words.has(w)).length}))
  .filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,3).map(x=>x.note.slice(0,110));
}
export function bridge(token:string,send=fetch){
 let enabled=/^[\w-]{43}$/.test(token);
 return {
  get enabled(){return enabled},
  disconnect(){enabled=false;token=''},
  async ask(input:string,approve:(text:string)=>Promise<boolean>){
   if(!enabled)throw Error('Bridge off');
   const message=clean(input);
   if(!message||message.length>500||message.startsWith('/')||message.includes(token)||/password|passphrase|bearer |api[ _-]?key|[\w-]{32,}/i.test(message))throw Error('Use a short public question without credentials.');
   if(!await approve(message))return;
   if(!enabled)throw Error('Bridge off');
   let res:Response;
   try{
    res=await send('https://aurex-assistant.onrender.com/api/v1/chat',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(120000),
     headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({message})});
   }catch{throw Error('Hosted connection unavailable.')}
   if(res.status===401){enabled=false;token='';throw Error('Pairing expired or revoked. Restart with a new companion token.')}
   if(res.status===429)throw Error('Hosted limit reached. Private mode still works.');
   if(!res.ok)throw Error('Hosted AI unavailable.');
   const data=await res.json().catch(()=>null);
   if(typeof data?.reply!=='string'||!clean(data.reply)||data.reply.includes(token))throw Error('Invalid reply.');
   return clean(data.reply).slice(0,1200);
  }
 };
}
