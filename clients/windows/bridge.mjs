import {createHmac,timingSafeEqual} from 'node:crypto';
import os from 'node:os';
export function createBridge(secret,now=Date.now){
 if(typeof secret!=='string'||secret.length<32)throw Error('Invalid secret');
 const seen=new Map();
 return function execute(job,signature){
 if(!job||typeof job.id!=='string'||job.id.length>128||!Number.isSafeInteger(job.expires)||job.expires<=now()||job.expires>now()+60000)throw Error('Invalid job');
 if(!['system.info','system.uptime'].includes(job.operation))throw Error('Operation denied');
 const expected=createHmac('sha256',secret).update(JSON.stringify([job.id,job.expires,job.operation])).digest();
 if(typeof signature!=='string'||!/^[a-f0-9]{64}$/.test(signature)||!timingSafeEqual(expected,Buffer.from(signature,'hex')))throw Error('Invalid signature');
 for(const [id,expiry] of seen)if(expiry<=now())seen.delete(id);
 if(seen.has(job.id)||seen.size>=10000)throw Error('Replay or capacity limit');
 seen.set(job.id,job.expires);
 return job.operation==='system.info'?{platform:os.platform(),architecture:os.arch(),memory:os.totalmem()}: {uptime:os.uptime()};
 };
}
