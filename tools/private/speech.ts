import {execFile} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export function speech(mode:'speak'|'listen',input=''){
 return new Promise<string>((resolve,reject)=>{
  if(process.platform!=='win32')return reject(Error('Windows speech required'));
  const system=process.env.SystemRoot||'C:\\Windows';
  const exe=join(system,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=join(dirname(fileURLToPath(import.meta.url)),'Speech.ps1');
  const child=execFile(exe,['-NoLogo','-NoProfile','-NonInteractive','-File',script,'-Mode',mode],
   {windowsHide:true,timeout:mode==='listen'?30000:90000,maxBuffer:65536,encoding:'utf8'},
   (error,output)=>error?reject(Error('Speech unavailable')):resolve(output.trim()));
  child.stdin?.on('error',reject);
  child.stdin?.end(input.slice(0,900));
 });
}
