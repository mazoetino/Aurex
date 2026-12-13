import type {AIProvider} from './provider.js';
export function localReasoning(model:string,send=fetch):AIProvider{
 if(!/^[a-zA-Z0-9_.:-]{1,100}$/.test(model))throw Error('Invalid local model');
 return {async respond(messages){
 if(!messages.length||Buffer.byteLength(JSON.stringify(messages))>24000)throw Error('Context limit');
 const r=await send('http://127.0.0.1:11434/api/chat',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,messages,stream:false,options:{num_ctx:2048,num_predict:512}}),signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error('Local reasoning unavailable');
 const data=await r.json() as {message?:{content?:unknown}};
 const answer=data.message?.content;
 if(typeof answer!=='string'||!answer.trim())throw Error('Empty local answer');
 return answer;
 }};
}
