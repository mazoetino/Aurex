import {clean,notesFor} from './bridge.js';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

type Fact={topic:string;value:string;updated:number;expires:number};
const normal=(s:string)=>clean(s).replace(/\s+/g,' ').toLowerCase();
const aad=Buffer.from('AUREX-private-lessons-v1');
export async function lessons(root:string,key:Buffer,clock=Date.now){
 const path=join(root,'lessons.aes');
 let rows:Fact[]=[];
 async function commit(next:Fact[]){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(aad);
  const data=Buffer.concat([cipher.update(JSON.stringify(next)),cipher.final()]);
  await writeFile(path+'.tmp',Buffer.concat([iv,cipher.getAuthTag(),data]),{mode:0o600});
  await rename(path+'.tmp',path);
  rows=next;
 }
 try{
  const data=await readFile(path);
  const dec=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  dec.setAAD(aad);
  dec.setAuthTag(data.subarray(12,28));
  rows=JSON.parse(Buffer.concat([dec.update(data.subarray(28)),dec.final()]).toString());
 }catch(e:any){if(e.code!=='ENOENT')throw Error('Cannot unlock private lessons. File preserved.')}
 async function expire(){
  const active=rows.filter(r=>r.expires>clock());
  if(active.length!==rows.length)await commit(active);
 }
 await expire();
 function find(topic:string){return rows.find(r=>r.topic===normal(topic)&&r.expires>clock())}
 return {
  expire,find,
  list:()=>rows.filter(r=>r.expires>clock()).map(r=>r.topic+' = '+r.value+' (provided by you, expires '+new Date(r.expires).toISOString().slice(0,10)+')'),
  relevant:(query:string)=>notesFor(query,rows.filter(r=>r.expires>clock()).map(r=>r.topic+': '+r.value)),
  async teach(topic:string,value:string,days:number,approve:(prior:string)=>Promise<boolean>){
   topic=normal(topic);value=clean(value);
   if(!topic||topic.length>60||!value||value.length>240||!Number.isInteger(days)||days<1||days>365)
    return 'Use a topic up to 60 characters, a value up to 240 and 1–365 days.';
   if(/password|passphrase|bearer |api[ _-]?key|private key|[\w-]{32,}/i.test(topic+' '+value))return 'Keep credentials out of lessons.';
   const old=find(topic);
   if(old?.value===value)return 'Already saved. Expiry unchanged.';
   if(old&&!await approve(old.value))return 'Unchanged.';
   const next=rows.filter(r=>r.topic!==topic&&r.expires>clock());
   if(next.length>=100)return 'Limit reached. Remove a lesson first.';
   const updated=clock();
   await commit([...next,{topic,value,updated,expires:updated+days*86400000}]);
   return 'Saved locally for '+days+' days.';
  },
  async forget(topic:string){
   if(!find(topic))return false;
   await commit(rows.filter(r=>r.topic!==normal(topic)));
   return true;
  }
 };
}
