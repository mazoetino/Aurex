import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const aad=Buffer.from('AUREX-owner-sface-v1');
function valid(v:unknown):v is number[]{
 return Array.isArray(v)&&v.length===128&&v.every(Number.isFinite)&&Math.abs(Math.hypot(...v)-1)<0.001;
}
function similar(a:number[],b:number[]){
 return a.reduce((sum,n,i)=>sum+n*b[i],0)>=0.55;
}
async function capture(enroll:boolean):Promise<number[][]>{
 const exe=join(dirname(fileURLToPath(import.meta.url)),'camera','AurexCamera.exe');
 const {stdout}=await promisify(execFile)(exe,[enroll?'--enroll':'--check'],{timeout:100000,windowsHide:true,maxBuffer:32000});
 return JSON.parse(stdout);
}
export async function face(root:string,key:Buffer,mode:string,approve:(prompt:string)=>Promise<boolean>,read=capture){
 const path=join(root,'owner-face.aes');
 if(mode==='forget'){
  if(!await approve('Delete the local owner face template?'))return 'cancel';
  await unlink(path).catch(e=>{if(e.code!=='ENOENT')throw e});
  return 'removed';
 }
 if(mode!=='enroll'&&mode!=='check')return 'help';
 const enroll=mode==='enroll';
 let prior:Buffer|undefined;
 try{prior=await readFile(path)}catch(e:any){if(e.code!=='ENOENT')throw e}
 if(enroll&&prior)return 'exists';
 if(!enroll&&!prior)return 'missing';
 if(!await approve(enroll?'Open camera and save one encrypted owner template? Only enroll yourself.':'Open camera for a local greeting check?'))return 'cancel';
 const shots=await read(enroll);
 if(!Array.isArray(shots)||shots.length!==(enroll?3:2)||!shots.every(valid)||
    !shots.every(v=>shots.every(s=>similar(v,s))))return 'unknown';
 if(enroll){
  const mean=shots[0].map((_,i)=>shots.reduce((sum,s)=>sum+s[i],0));
  const norm=Math.hypot(...mean);
  const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
  c.setAAD(aad);
  const body=Buffer.concat([c.update(JSON.stringify(mean.map(n=>n/norm))),c.final()]);
  await writeFile(path,Buffer.concat([iv,c.getAuthTag(),body]),{flag:'wx',mode:0o600});
  return 'enrolled';
 }
 const d=createDecipheriv('aes-256-gcm',key,prior!.subarray(0,12));
 d.setAAD(aad);d.setAuthTag(prior!.subarray(12,28));
 const owner=JSON.parse(Buffer.concat([d.update(prior!.subarray(28)),d.final()]).toString());
 return valid(owner)&&shots.every(v=>similar(v,owner))?'match':'unknown';
}
